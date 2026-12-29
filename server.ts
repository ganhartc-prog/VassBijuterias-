import 'dotenv/config';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  aggregateAndValidateCheckoutPayload,
  authenticateAdminUserFromHeader,
  authenticateVerifiedUserFromHeader,
  checkIsAdminUser,
  handleAdminOrdersTransition,
  handleAdminSession,
  handleAdminStockMovement,
  handleHealth,
  handleMarketingGenerateCopy,
  handleMarketingGenerateImage,
  handleOrdersCheckout,
  handleStudioAnalyze,
  handleStudioEdit,
  handleStudioProviders,
  handleStudioProvidersHealth,
  isValidEntityId,
  resolveAllowedCorsOrigin,
  type VerifiedUser,
} from './src/backend/vassApiCore.ts';
import { ensureUploadDir, saveBase64MediaFile } from './src/backend/mediaStorage.ts';

export { aggregateAndValidateCheckoutPayload, checkIsAdminUser, isValidEntityId };

interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  bucketName: string;
}

function createSlidingRateLimiter(opts: RateLimitOptions) {
  const hits = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const cutoff = now - opts.windowMs;
    const ipKey = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${opts.bucketName}:${ipKey}`;

    if (hits.size > 5000) {
      for (const [k, stamps] of hits.entries()) {
        if (!stamps.length || stamps[stamps.length - 1] <= cutoff) {
          hits.delete(k);
        }
      }
    }

    const recent = (hits.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= opts.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((recent[0] + opts.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'Demasiados pedidos em pouco tempo. Aguarde alguns segundos antes de tentar novamente.',
      });
      return;
    }

    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

async function requireVerifiedAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const result = await authenticateVerifiedUserFromHeader(req.headers.authorization);
  if (result.ok === false) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.locals.verifiedUser = result.user;
  next();
}

async function requireAdminAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const result = await authenticateAdminUserFromHeader(req.headers.authorization);
  if (result.ok === false) {
    res.status(result.status).json({ error: result.error, code: result.code });
    return;
  }
  res.locals.verifiedUser = result.user;
  res.locals.adminRole = result.role;
  res.locals.adminLabel = result.label;
  next();
}

export async function createVassApp(options?: {
  enableVite?: boolean;
  rateLimits?: {
    apiMax?: number;
    sensitiveMax?: number;
    checkoutMax?: number;
    windowMs?: number;
  };
}): Promise<Express> {
  const app = express();
  app.disable('x-powered-by');

  ensureUploadDir();

  // Cabeçalhos de segurança globais (compatíveis com iframe AI Studio, Cloudflare Workers e popups Firebase Auth)
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('X-DNS-Prefetch-Control', 'off');

    const allowedCorsOrigin = resolveAllowedCorsOrigin(
      req.headers.origin,
      process.env.APP_URL,
    );
    if (allowedCorsOrigin && req.path.startsWith('/api/')) {
      res.setHeader('Access-Control-Allow-Origin', allowedCorsOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Max-Age', '86400');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }

    const normalizedPath = req.path.toLowerCase();
    if (normalizedPath === '/admin' || normalizedPath.startsWith('/admin/')) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
    }
    next();
  });

  app.use(express.json({ limit: '8mb' }));
  app.use(
    '/uploads',
    express.static(path.resolve(process.cwd(), 'public', 'uploads'), {
      dotfiles: 'deny',
      index: false,
      maxAge: '7d',
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; sandbox");
        res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      },
    }),
  );

  const windowMs = options?.rateLimits?.windowMs ?? 60_000;
  const apiRateLimiter = createSlidingRateLimiter({
    bucketName: 'api-global',
    windowMs,
    maxRequests: options?.rateLimits?.apiMax ?? 180,
  });
  const sensitiveRateLimiter = createSlidingRateLimiter({
    bucketName: 'api-sensitive',
    windowMs,
    maxRequests: options?.rateLimits?.sensitiveMax ?? 60,
  });
  const checkoutRateLimiter = createSlidingRateLimiter({
    bucketName: 'api-checkout',
    windowMs: options?.rateLimits?.windowMs ?? 300_000,
    maxRequests: options?.rateLimits?.checkoutMax ?? 25,
  });

  app.use('/api/', apiRateLimiter);
  app.use('/api/admin/', sensitiveRateLimiter);
  app.use('/api/media/', sensitiveRateLimiter);
  app.use('/api/marketing/', sensitiveRateLimiter);
  app.use('/api/studio/', sensitiveRateLimiter);
  app.use('/api/orders/checkout', checkoutRateLimiter);

  app.get('/api/health', (_req: Request, res: Response) => {
    const out = handleHealth();
    res.status(out.status).json(out.data);
  });

  app.get('/api/admin/session', requireAdminAuth, (_req: Request, res: Response) => {
    const user = res.locals.verifiedUser as VerifiedUser;
    const out = handleAdminSession(
      user,
      String(res.locals.adminRole ?? 'admin'),
      String(res.locals.adminLabel ?? 'Administração'),
    );
    res.status(out.status).json(out.data);
  });

  app.post('/api/orders/checkout', requireVerifiedAuth, async (req: Request, res: Response) => {
    const user = res.locals.verifiedUser as VerifiedUser;
    const out = await handleOrdersCheckout(user, req.body);
    res.status(out.status).json(out.data);
  });

  app.post('/api/admin/stock/movement', requireAdminAuth, async (req: Request, res: Response) => {
    const user = res.locals.verifiedUser as VerifiedUser;
    const out = await handleAdminStockMovement(user, req.body);
    res.status(out.status).json(out.data);
  });

  app.post(
    '/api/admin/orders/transition',
    requireAdminAuth,
    async (req: Request, res: Response) => {
      const user = res.locals.verifiedUser as VerifiedUser;
      const out = await handleAdminOrdersTransition(user, req.body);
      res.status(out.status).json(out.data);
    },
  );

  app.post('/api/media/upload', requireAdminAuth, (req: Request, res: Response) => {
    try {
      const { dataUrl, prefix } = req.body as { dataUrl?: unknown; prefix?: unknown };
      if (typeof dataUrl !== 'string') {
        res.status(400).json({ error: 'Campo dataUrl em falta.' });
        return;
      }
      const saved = saveBase64MediaFile({
        dataUrl,
        prefix: typeof prefix === 'string' ? prefix : 'vass',
      });
      res.json(saved);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erro ao guardar imagem.';
      res.status(400).json({ error: message });
    }
  });

  app.post(
    '/api/marketing/generate-copy',
    requireAdminAuth,
    async (req: Request, res: Response) => {
      const user = res.locals.verifiedUser as VerifiedUser;
      const out = await handleMarketingGenerateCopy(user, req.body);
      res.status(out.status).json(out.data);
    },
  );

  app.post(
    '/api/marketing/generate-image',
    requireAdminAuth,
    async (req: Request, res: Response) => {
      const user = res.locals.verifiedUser as VerifiedUser;
      const out = await handleMarketingGenerateImage(user, req.body);
      res.status(out.status).json(out.data);
    },
  );

  app.get('/api/studio/providers', requireAdminAuth, async (_req: Request, res: Response) => {
    const user = res.locals.verifiedUser as VerifiedUser;
    const out = await handleStudioProviders(user);
    res.status(out.status).json(out.data);
  });

  app.post(
    '/api/studio/providers/health',
    requireAdminAuth,
    async (req: Request, res: Response) => {
      const user = res.locals.verifiedUser as VerifiedUser;
      const out = await handleStudioProvidersHealth(user, req.body);
      res.status(out.status).json(out.data);
    },
  );

  app.post('/api/studio/analyze', requireAdminAuth, async (req: Request, res: Response) => {
    const user = res.locals.verifiedUser as VerifiedUser;
    const out = await handleStudioAnalyze(user, req.body);
    res.status(out.status).json(out.data);
  });

  app.post('/api/studio/edit', requireAdminAuth, async (req: Request, res: Response) => {
    const user = res.locals.verifiedUser as VerifiedUser;
    const out = await handleStudioEdit(user, req.body);
    res.status(out.status).json(out.data);
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Endpoint API não encontrado.' });
  });

  const enableVite = options?.enableVite ?? true;
  if (enableVite) {
    const isProd = process.env.NODE_ENV === 'production';
    if (!isProd) {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true, hmr: false, ws: false },
        appType: 'spa',
      });
      app.get('/@vite/client', async (_req: Request, res: Response, next: NextFunction) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result?.code) {
            next();
            return;
          }
          const patchedCode = result.code
            .replace(/\btransport\.connect\(/g, '(async () => {})(')
            .replace(/\bthrow new SendBeforeConnectError\(/g, 'return; // (');
          res.type('application/javascript').send(patchedCode);
        } catch (err) {
          next(err);
        }
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(process.cwd(), 'dist');
      app.use(
        express.static(distDir, {
          dotfiles: 'deny',
          setHeaders: (res, filePath) => {
            if (filePath.includes(`${path.sep}assets${path.sep}`)) {
              res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            } else if (
              filePath.endsWith(`${path.sep}sw.js`) ||
              filePath.endsWith(`${path.sep}manifest.webmanifest`)
            ) {
              res.setHeader('Cache-Control', 'no-cache');
            }
          },
        }),
      );
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return app;
}

async function startServer(): Promise<void> {
  const PORT = 3000;
  const app = await createVassApp({ enableVite: true });
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VASS-ACESSÓRIOS server running at http://0.0.0.0:${PORT}`);
  });
}

const isMainEntry =
  Boolean(process.argv[1]) &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isMainEntry) {
  startServer().catch((err) => {
    console.error('Erro fatal ao iniciar servidor VASS-ACESSÓRIOS:', err);
    process.exit(1);
  });
}
