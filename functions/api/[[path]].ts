import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };
import { setFirebaseAppletConfig } from '../../src/backend/firestoreRest.ts';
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
} from '../../src/backend/vassApiCore.ts';

interface CloudflareEnv {
  GEMINI_API_KEY?: string;
  NVIDIA_API_KEY?: string;
  APMIX_API_KEY?: string;
  HUGGINGFACE_API_KEY?: string;
  CLOUDFLARE_ACCOUNT_ID?: string;
  CLOUDFLARE_API_TOKEN?: string;
  APP_URL?: string;
  [key: string]: string | undefined;
}

interface CFPagesContext {
  request: Request;
  env: CloudflareEnv;
  params?: {
    path?: string | string[];
  };
}

const MAX_JSON_BODY_BYTES = 8 * 1024 * 1024;

function syncEdgeEnvToProcessEnv(env: CloudflareEnv): void {
  setFirebaseAppletConfig({
    apiKey: firebaseConfig.apiKey,
    projectId: firebaseConfig.projectId,
    firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
  });

  if (typeof process !== 'undefined' && process.env) {
    const keys: Array<keyof CloudflareEnv> = [
      'GEMINI_API_KEY',
      'NVIDIA_API_KEY',
      'APMIX_API_KEY',
      'HUGGINGFACE_API_KEY',
      'CLOUDFLARE_ACCOUNT_ID',
      'CLOUDFLARE_API_TOKEN',
      'APP_URL',
    ];
    for (const key of keys) {
      const val = env[key];
      if (typeof val === 'string' && val.length > 0) {
        process.env[String(key)] = val;
      }
    }
  }
}

function buildSecurityAndCorsHeaders(
  request: Request,
  env: CloudflareEnv,
): Headers {
  const headers = new Headers();
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set('Cache-Control', 'no-store');

  const allowedOrigin = resolveAllowedCorsOrigin(
    request.headers.get('Origin'),
    env.APP_URL,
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

function jsonResponse(
  status: number,
  data: unknown,
  headers: Headers,
): Response {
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

export async function onRequest(context: CFPagesContext): Promise<Response> {
  const { request, env } = context;
  syncEdgeEnvToProcessEnv(env);

  const headers = buildSecurityAndCorsHeaders(request, env);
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
          'Armazenamento local em disco não está disponível no Cloudflare Pages Edge. Utilize "Firebase Cloud Storage" nas definições ou indique um URL HTTPS seguro.',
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
