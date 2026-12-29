import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };
import { setFirebaseAppletConfig } from './backend/firestoreRest.ts';
import {
  authenticateAdminUserFromHeader,
  authenticateVerifiedUserFromHeader,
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
  resolveAllowedCorsOrigin,
} from './backend/vassApiCore.ts';

export interface WorkerAssetsBinding {
  fetch(request: Request | string): Promise<Response>;
}

export interface WorkerEnv {
  ASSETS?: WorkerAssetsBinding;
  WORKER_MODE?: string;
  GEMINI_API_KEY?: string;
  NVIDIA_API_KEY?: string;
  APMIX_API_KEY?: string;
  HUGGINGFACE_API_KEY?: string;
  CLOUDFLARE_ACCOUNT_ID?: string;
  CLOUDFLARE_API_TOKEN?: string;
  APP_URL?: string;
  STOREFRONT_URL?: string;
  ADMIN_URL?: string;
  [key: string]: unknown;
}

const MAX_JSON_BODY_BYTES = 8 * 1024 * 1024;

function syncEdgeEnvToProcessEnv(env: WorkerEnv): void {
  setFirebaseAppletConfig({
    apiKey: firebaseConfig.apiKey,
    projectId: firebaseConfig.projectId,
    firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
  });

  if (typeof process !== 'undefined' && process.env) {
    const keys: Array<keyof WorkerEnv> = [
      'GEMINI_API_KEY',
      'NVIDIA_API_KEY',
      'APMIX_API_KEY',
      'HUGGINGFACE_API_KEY',
      'CLOUDFLARE_ACCOUNT_ID',
      'CLOUDFLARE_API_TOKEN',
      'APP_URL',
      'STOREFRONT_URL',
      'ADMIN_URL',
    ];
    for (const key of keys) {
      const val = env[key];
      if (typeof val === 'string' && val.length > 0) {
        process.env[String(key)] = val;
      }
    }
  }
}

function buildApiSecurityAndCorsHeaders(
  request: Request,
  env: WorkerEnv,
): Headers {
  const headers = new Headers();
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set('Cache-Control', 'no-store');

  const extraAllowedUrls = [env.APP_URL, env.STOREFRONT_URL, env.ADMIN_URL].filter(
    (v): v is string => typeof v === 'string' && v.trim().length > 0,
  );
  const allowedOrigin = resolveAllowedCorsOrigin(
    request.headers.get('Origin'),
    extraAllowedUrls,
    request.url,
  );
  if (allowedOrigin) {
    headers.set('Access-Control-Allow-Origin', allowedOrigin);
    headers.set('Vary', 'Origin');
    headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    headers.set('Access-Control-Max-Age', '86400');
  }
  return headers;
}

function jsonResponse(status: number, data: unknown, headers: Headers): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers,
  });
}

async function readSafeJsonBody(
  request: Request,
): Promise<{ ok: true; body: unknown } | { ok: false; status: number; error: string }> {
  const declaredLen = Number(request.headers.get('content-length') || '0');
  if (Number.isFinite(declaredLen) && declaredLen > MAX_JSON_BODY_BYTES) {
    return {
      ok: false,
      status: 413,
      error: 'Pedido excede o tamanho máximo permitido (8 MB).',
    };
  }
  const text = await request.text();
  if (text.length > MAX_JSON_BODY_BYTES) {
    return {
      ok: false,
      status: 413,
      error: 'Pedido excede o tamanho máximo permitido (8 MB).',
    };
  }
  if (!text.trim()) {
    return { ok: true, body: {} };
  }
  try {
    return { ok: true, body: JSON.parse(text) as unknown };
  } catch {
    return {
      ok: false,
      status: 400,
      error: 'Corpo JSON inválido.',
    };
  }
}

async function handleApiRequest(request: Request, env: WorkerEnv): Promise<Response> {
  const headers = buildApiSecurityAndCorsHeaders(request, env);
  if (request.method === 'OPTIONS') {
    headers.delete('Content-Type');
    return new Response(null, { status: 204, headers });
  }

  const url = new URL(request.url);
  const apiPath = url.pathname.replace(/\/+$/, '') || '/api';
  const authHeader = request.headers.get('Authorization');

  if (request.method === 'GET' && apiPath === '/api/health') {
    const out = handleHealth();
    return jsonResponse(out.status, out.data, headers);
  }

  if (request.method === 'GET' && apiPath === '/api/admin/session') {
    const authResult = await authenticateAdminUserFromHeader(authHeader);
    if (authResult.ok === false) {
      return jsonResponse(
        authResult.status,
        { error: authResult.error, code: authResult.code },
        headers,
      );
    }
    const out = handleAdminSession(authResult.user, authResult.role, authResult.label);
    return jsonResponse(out.status, out.data, headers);
  }

  if (request.method === 'GET' && apiPath === '/api/studio/providers') {
    const authResult = await authenticateAdminUserFromHeader(authHeader);
    if (authResult.ok === false) {
      return jsonResponse(
        authResult.status,
        { error: authResult.error, code: authResult.code },
        headers,
      );
    }
    const out = await handleStudioProviders(authResult.user);
    return jsonResponse(out.status, out.data, headers);
  }

  if (request.method === 'POST' && apiPath === '/api/orders/checkout') {
    const authResult = await authenticateVerifiedUserFromHeader(authHeader);
    if (authResult.ok === false) {
      return jsonResponse(authResult.status, { error: authResult.error }, headers);
    }
    const parsed = await readSafeJsonBody(request);
    if (parsed.ok === false) {
      return jsonResponse(parsed.status, { error: parsed.error }, headers);
    }
    const out = await handleOrdersCheckout(authResult.user, parsed.body);
    return jsonResponse(out.status, out.data, headers);
  }

  if (request.method === 'POST' && apiPath === '/api/admin/stock/movement') {
    const authResult = await authenticateAdminUserFromHeader(authHeader);
    if (authResult.ok === false) {
      return jsonResponse(
        authResult.status,
        { error: authResult.error, code: authResult.code },
        headers,
      );
    }
    const parsed = await readSafeJsonBody(request);
    if (parsed.ok === false) {
      return jsonResponse(parsed.status, { error: parsed.error }, headers);
    }
    const out = await handleAdminStockMovement(authResult.user, parsed.body);
    return jsonResponse(out.status, out.data, headers);
  }

  if (request.method === 'POST' && apiPath === '/api/admin/orders/transition') {
    const authResult = await authenticateAdminUserFromHeader(authHeader);
    if (authResult.ok === false) {
      return jsonResponse(
        authResult.status,
        { error: authResult.error, code: authResult.code },
        headers,
      );
    }
    const parsed = await readSafeJsonBody(request);
    if (parsed.ok === false) {
      return jsonResponse(parsed.status, { error: parsed.error }, headers);
    }
    const out = await handleAdminOrdersTransition(authResult.user, parsed.body);
    return jsonResponse(out.status, out.data, headers);
  }

  if (request.method === 'POST' && apiPath === '/api/media/upload') {
    const authResult = await authenticateAdminUserFromHeader(authHeader);
    if (authResult.ok === false) {
      return jsonResponse(
        authResult.status,
        { error: authResult.error, code: authResult.code },
        headers,
      );
    }
    return jsonResponse(
      501,
      {
        error:
          'Upload direto desativado na rota gratuita Cloudflare (sem Firebase Storage nem plano Blaze). Fotos novas: enviar por WhatsApp para tratamento e publicação.',
      },
      headers,
    );
  }

  if (request.method === 'POST' && apiPath === '/api/marketing/generate-copy') {
    const authResult = await authenticateAdminUserFromHeader(authHeader);
    if (authResult.ok === false) {
      return jsonResponse(
        authResult.status,
        { error: authResult.error, code: authResult.code },
        headers,
      );
    }
    const parsed = await readSafeJsonBody(request);
    if (parsed.ok === false) {
      return jsonResponse(parsed.status, { error: parsed.error }, headers);
    }
    const out = await handleMarketingGenerateCopy(parsed.body);
    return jsonResponse(out.status, out.data, headers);
  }

  if (request.method === 'POST' && apiPath === '/api/marketing/generate-image') {
    const authResult = await authenticateAdminUserFromHeader(authHeader);
    if (authResult.ok === false) {
      return jsonResponse(
        authResult.status,
        { error: authResult.error, code: authResult.code },
        headers,
      );
    }
    const parsed = await readSafeJsonBody(request);
    if (parsed.ok === false) {
      return jsonResponse(parsed.status, { error: parsed.error }, headers);
    }
    const out = await handleMarketingGenerateImage(parsed.body);
    return jsonResponse(out.status, out.data, headers);
  }

  if (request.method === 'POST' && apiPath === '/api/studio/providers/health') {
    const authResult = await authenticateAdminUserFromHeader(authHeader);
    if (authResult.ok === false) {
      return jsonResponse(
        authResult.status,
        { error: authResult.error, code: authResult.code },
        headers,
      );
    }
    const parsed = await readSafeJsonBody(request);
    if (parsed.ok === false) {
      return jsonResponse(parsed.status, { error: parsed.error }, headers);
    }
    const out = await handleStudioProvidersHealth(authResult.user, parsed.body);
    return jsonResponse(out.status, out.data, headers);
  }

  if (request.method === 'POST' && apiPath === '/api/studio/analyze') {
    const authResult = await authenticateAdminUserFromHeader(authHeader);
    if (authResult.ok === false) {
      return jsonResponse(
        authResult.status,
        { error: authResult.error, code: authResult.code },
        headers,
      );
    }
    const parsed = await readSafeJsonBody(request);
    if (parsed.ok === false) {
      return jsonResponse(parsed.status, { error: parsed.error }, headers);
    }
    const out = await handleStudioAnalyze(authResult.user, parsed.body);
    return jsonResponse(out.status, out.data, headers);
  }

  if (request.method === 'POST' && apiPath === '/api/studio/edit') {
    const authResult = await authenticateAdminUserFromHeader(authHeader);
    if (authResult.ok === false) {
      return jsonResponse(
        authResult.status,
        { error: authResult.error, code: authResult.code },
        headers,
      );
    }
    const parsed = await readSafeJsonBody(request);
    if (parsed.ok === false) {
      return jsonResponse(parsed.status, { error: parsed.error }, headers);
    }
    const out = await handleStudioEdit(authResult.user, parsed.body);
    return jsonResponse(out.status, out.data, headers);
  }

  return jsonResponse(404, { error: 'Endpoint API não encontrado.' }, headers);
}

async function handleStaticAssetRequest(request: Request, env: WorkerEnv): Promise<Response> {
  if (!env.ASSETS) {
    return new Response(
      JSON.stringify({
        error: 'Binding ASSETS de Workers Static Assets não configurado.',
      }),
      {
        status: 500,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      },
    );
  }

  const assetResponse = await env.ASSETS.fetch(request);
  const url = new URL(request.url);
  const pathname = url.pathname;
  const isAdminRoute =
    env.WORKER_MODE === 'admin' || pathname === '/admin' || pathname.startsWith('/admin/');

  const lastSegment = pathname.split('/').pop() || '';
  const hasFileExtension = /\.[a-z0-9]{1,12}$/i.test(lastSegment);
  const isHtmlFile = /\.html?$/i.test(lastSegment);
  const isAssetPath = pathname.startsWith('/assets/') || pathname.startsWith('/src/assets/');
  const rawContentType = (assetResponse.headers.get('Content-Type') || '').toLowerCase();

  // Proteção crítica: se o SPA fallback (not_found_handling) devolver HTML para um ficheiro JS/CSS/imagem em falta,
  // retornar 404 real sem cache para nunca envenenar caches com MIME text/html sob URL .js.
  if ((isAssetPath || (hasFileExtension && !isHtmlFile)) && rawContentType.includes('text/html')) {
    return new Response('Recurso estático não encontrado.', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        'X-Content-Type-Options': 'nosniff',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  }

  const outHeaders = new Headers(assetResponse.headers);
  if (!outHeaders.has('X-Content-Type-Options')) {
    outHeaders.set('X-Content-Type-Options', 'nosniff');
  }
  if (!outHeaders.has('Referrer-Policy')) {
    outHeaders.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  }
  if (!outHeaders.has('Permissions-Policy')) {
    outHeaders.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  }
  if (!outHeaders.has('Cross-Origin-Opener-Policy')) {
    outHeaders.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  }

  if (pathname === '/sw.js' || pathname === '/manifest.webmanifest') {
    outHeaders.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    outHeaders.set('Pragma', 'no-cache');
  } else if (pathname.startsWith('/assets/') && assetResponse.ok) {
    outHeaders.set('Cache-Control', 'public, max-age=31536000, immutable');
    if (pathname.endsWith('.js') || pathname.endsWith('.mjs')) {
      outHeaders.set('Content-Type', 'text/javascript; charset=utf-8');
    } else if (pathname.endsWith('.css')) {
      outHeaders.set('Content-Type', 'text/css; charset=utf-8');
    }
  } else if (!isAdminRoute && (rawContentType.includes('text/html') || !hasFileExtension)) {
    outHeaders.set('Cache-Control', 'public, max-age=0, must-revalidate');
  }

  if (isAdminRoute) {
    outHeaders.set('X-Robots-Tag', 'noindex, nofollow');
    outHeaders.set('X-Frame-Options', 'DENY');
    const isHtmlOrRoute = rawContentType.includes('text/html') || !lastSegment.includes('.');
    if (isHtmlOrRoute) {
      outHeaders.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      outHeaders.set('Pragma', 'no-cache');
    }
  }

  return new Response(assetResponse.body, {
    status: assetResponse.status,
    statusText: assetResponse.statusText,
    headers: outHeaders,
  });
}

export default {
  async fetch(request: Request, env: WorkerEnv = {}): Promise<Response> {
    syncEdgeEnvToProcessEnv(env);
    const url = new URL(request.url);
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      return handleApiRequest(request, env);
    }
    return handleStaticAssetRequest(request, env);
  },
};
