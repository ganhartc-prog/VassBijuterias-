import defaultFirebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

export interface FirebaseAppletConfig {
  apiKey: string;
  projectId: string;
  firestoreDatabaseId: string;
}

let customFirebaseConfig: FirebaseAppletConfig | null = null;

export function setFirebaseAppletConfig(config: FirebaseAppletConfig): void {
  customFirebaseConfig = config;
}

export function loadFirebaseAppletConfig(): FirebaseAppletConfig {
  if (customFirebaseConfig) {
    return customFirebaseConfig;
  }
  return defaultFirebaseConfig as FirebaseAppletConfig;
}

export function getFirestoreDbBase(): {
  dbPath: string;
  apiBase: string;
  projectId: string;
  databaseId: string;
  apiKey: string;
} {
  const cfg = loadFirebaseAppletConfig();
  const dbId = cfg.firestoreDatabaseId || '(default)';
  const dbPath = `projects/${cfg.projectId}/databases/${dbId}`;
  return {
    dbPath,
    apiBase: `https://firestore.googleapis.com/v1/${dbPath}`,
    projectId: cfg.projectId,
    databaseId: dbId,
    apiKey: cfg.apiKey,
  };
}

export type FirestoreValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { stringValue: string }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

export interface FirestoreDocument {
  name: string;
  fields?: Record<string, FirestoreValue>;
  createTime?: string;
  updateTime?: string;
}

export function toFirestoreValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  if (typeof val === 'boolean') {
    return { booleanValue: val };
  }
  if (typeof val === 'number') {
    if (Number.isInteger(val)) {
      return { integerValue: String(val) };
    }
    return { doubleValue: val };
  }
  if (typeof val === 'string') {
    return { stringValue: val };
  }
  if (val instanceof Date) {
    return { timestampValue: val.toISOString() };
  }
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.map((item) => toFirestoreValue(item)),
      },
    };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export function toFirestoreFields(obj: Record<string, unknown>): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      fields[k] = toFirestoreValue(v);
    }
  }
  return fields;
}

export function fromFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return undefined;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('stringValue' in val) return val.stringValue;
  if ('arrayValue' in val) {
    return (val.arrayValue.values ?? []).map((item) => fromFirestoreValue(item));
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields ?? {})) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

export function fromFirestoreDoc<T = Record<string, unknown>>(doc: FirestoreDocument): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc.fields ?? {})) {
    out[k] = fromFirestoreValue(v);
  }
  return out as T;
}

export function formatSafeErrorDetail(err: unknown, fallbackStatus?: number): string {
  const redact = (value: string): string =>
    value
      .replace(/AIza[0-9A-Za-z_-]{16,}/g, '[REDACTED_KEY]')
      .replace(/gsk_[0-9A-Za-z_-]{16,}/g, '[REDACTED_KEY]')
      .replace(/sk-or-[0-9A-Za-z_-]{16,}/g, '[REDACTED_KEY]')
      .replace(/sk-[0-9A-Za-z_-]{16,}/g, '[REDACTED_KEY]')
      .replace(/nvapi-[0-9A-Za-z_-]{16,}/g, '[REDACTED_KEY]')
      .replace(/hf_[0-9A-Za-z_-]{16,}/g, '[REDACTED_KEY]')
      .replace(/(?:Bearer|api_token|x-api-key|apikey)[:=\s]+[A-Za-z0-9._-]{10,}/gi, '[REDACTED_CREDENTIAL]')
      .slice(0, 320);

  if (typeof err === 'string') {
    const trimmed = err.trim();
    if (!trimmed || trimmed === '[object Object]') {
      return fallbackStatus ? `HTTP ${fallbackStatus}: erro desconhecido.` : 'erro desconhecido.';
    }
    return redact(trimmed);
  }

  if (err instanceof Error) {
    const anyErr = err as Error & { statusCode?: number; code?: string };
    const status = typeof anyErr.statusCode === 'number' ? anyErr.statusCode : fallbackStatus;
    const code = typeof anyErr.code === 'string' && anyErr.code.trim() ? anyErr.code.trim() : undefined;
    const msg =
      anyErr.message && anyErr.message.trim() && anyErr.message.trim() !== '[object Object]'
        ? anyErr.message.trim()
        : 'erro sem mensagem';
    const prefixParts: string[] = [];
    if (status) prefixParts.push(`HTTP ${status}`);
    if (code) prefixParts.push(code);
    return redact(prefixParts.length ? `${prefixParts.join(' ')}: ${msg}` : msg);
  }

  if (Array.isArray(err) && err.length > 0) {
    return formatSafeErrorDetail(err[0], fallbackStatus);
  }

  if (err && typeof err === 'object') {
    const rec = err as {
      error?: unknown;
      message?: unknown;
      status?: unknown;
      statusCode?: unknown;
      code?: unknown;
      raw?: unknown;
    };
    if (rec.error !== undefined && rec.error !== err) {
      const nestedStatus =
        typeof rec.statusCode === 'number'
          ? rec.statusCode
          : typeof rec.code === 'number'
            ? rec.code
            : fallbackStatus;
      return formatSafeErrorDetail(rec.error, nestedStatus);
    }
    const status =
      typeof rec.statusCode === 'number'
        ? rec.statusCode
        : typeof rec.code === 'number'
          ? rec.code
          : fallbackStatus;
    const code =
      typeof rec.status === 'string' && rec.status.trim()
        ? rec.status.trim()
        : typeof rec.code === 'string' && rec.code.trim()
          ? rec.code.trim()
          : undefined;
    const msg =
      typeof rec.message === 'string' && rec.message.trim() && rec.message.trim() !== '[object Object]'
        ? rec.message.trim()
        : typeof rec.raw === 'string' && rec.raw.trim()
          ? rec.raw.trim()
          : (() => {
              try {
                const json = JSON.stringify(rec);
                return json && json !== '{}' ? json : 'erro sem detalhes';
              } catch {
                return 'erro sem detalhes';
              }
            })();
    const prefixParts: string[] = [];
    if (status) prefixParts.push(`HTTP ${status}`);
    if (code) prefixParts.push(code);
    return redact(prefixParts.length ? `${prefixParts.join(' ')}: ${msg}` : msg);
  }

  return fallbackStatus ? `HTTP ${fallbackStatus}: erro desconhecido.` : 'erro desconhecido.';
}

export function isFirestorePreconditionOrConflictError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { statusCode?: number; code?: string; message?: string };
  if (e.statusCode === 409) return true;
  if (e.code === 'ALREADY_EXISTS' || e.code === 'ABORTED' || e.code === 'FAILED_PRECONDITION') {
    return true;
  }
  const msg = typeof e.message === 'string' ? e.message : '';
  return /ALREADY_EXISTS|FAILED_PRECONDITION|ABORTED/i.test(msg);
}

async function firestoreRequest<T>(
  url: string,
  idToken: string,
  init: RequestInit = {},
): Promise<T> {
  const { dbPath, projectId, databaseId, apiKey } = getFirestoreDbBase();
  let requestUrl = url;
  if (apiKey && !/[?&]key=/.test(requestUrl)) {
    const sep = requestUrl.includes('?') ? '&' : '?';
    requestUrl = `${requestUrl}${sep}key=${encodeURIComponent(apiKey)}`;
  }
  const routingParams =
    databaseId === '(default)'
      ? `project_id=${encodeURIComponent(projectId)}`
      : `project_id=${encodeURIComponent(projectId)}&database_id=${encodeURIComponent(databaseId)}`;

  const res = await fetch(requestUrl, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
      'google-cloud-resource-prefix': dbPath,
      'x-goog-request-params': routingParams,
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  let parsed: unknown = {};
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { raw: text };
    }
  }
  if (!res.ok) {
    const first = Array.isArray(parsed) ? parsed[0] : parsed;
    const errRec = (first && typeof first === 'object' ? first : {}) as {
      error?: { message?: unknown; status?: unknown; code?: unknown } | string;
      message?: unknown;
      raw?: unknown;
    };
    const nestedErr = errRec.error && typeof errRec.error === 'object' ? errRec.error : undefined;
    const rawMsg =
      typeof nestedErr?.message === 'string'
        ? nestedErr.message
        : typeof errRec.error === 'string'
          ? errRec.error
          : typeof errRec.message === 'string'
            ? errRec.message
            : typeof errRec.raw === 'string'
              ? errRec.raw
              : formatSafeErrorDetail(parsed, res.status);
    const errCode =
      typeof nestedErr?.status === 'string'
        ? nestedErr.status
        : typeof nestedErr?.code === 'string'
          ? nestedErr.code
          : undefined;
    const err = new Error(rawMsg || `Erro Firestore (HTTP ${res.status})`) as Error & {
      statusCode?: number;
      code?: string;
    };
    err.statusCode = res.status;
    err.code = errCode;
    throw err;
  }
  return parsed as T;
}

export async function getFirestoreDocRest(
  docRelPath: string,
  idToken: string,
  transaction?: string,
): Promise<FirestoreDocument | null> {
  const { apiBase } = getFirestoreDbBase();
  const qs = transaction ? `?transaction=${encodeURIComponent(transaction)}` : '';
  const url = `${apiBase}/documents/${docRelPath}${qs}`;
  try {
    return await firestoreRequest<FirestoreDocument>(url, idToken, { method: 'GET' });
  } catch (err) {
    const e = err as { statusCode?: number };
    if (e.statusCode === 404) return null;
    throw err;
  }
}

export async function listFirestoreCollectionRest(
  collectionRelPath: string,
  idToken: string,
  transaction?: string,
): Promise<FirestoreDocument[]> {
  const { apiBase } = getFirestoreDbBase();
  const params = new URLSearchParams({ pageSize: '50' });
  if (transaction) params.set('transaction', transaction);
  const url = `${apiBase}/documents/${collectionRelPath}?${params.toString()}`;
  const res = await firestoreRequest<{ documents?: FirestoreDocument[] }>(url, idToken, {
    method: 'GET',
  });
  return res.documents ?? [];
}

/**
 * Percorre todas as páginas de uma coleção Firestore via nextPageToken.
 * Se maxPages for ultrapassado, lança erro (fail-closed) em vez de truncar silenciosamente.
 */
export async function listAllFirestoreCollectionRest(
  collectionRelPath: string,
  idToken: string,
  options?: {
    pageSize?: number;
    maxPages?: number;
    transaction?: string;
  },
): Promise<FirestoreDocument[]> {
  const { apiBase } = getFirestoreDbBase();
  const pageSize = Math.max(1, Math.min(300, Math.round(options?.pageSize ?? 300)));
  const maxPages = Math.max(1, Math.min(200, Math.round(options?.maxPages ?? 50)));
  const allDocs: FirestoreDocument[] = [];
  let pageToken: string | undefined;

  for (let page = 0; page < maxPages; page++) {
    const params = new URLSearchParams({ pageSize: String(pageSize) });
    if (options?.transaction) params.set('transaction', options.transaction);
    if (pageToken) params.set('pageToken', pageToken);

    const url = `${apiBase}/documents/${collectionRelPath}?${params.toString()}`;
    const res = await firestoreRequest<{
      documents?: FirestoreDocument[];
      nextPageToken?: string;
    }>(url, idToken, { method: 'GET' });

    if (res.documents?.length) {
      allDocs.push(...res.documents);
    }

    if (!res.nextPageToken) {
      return allDocs;
    }
    pageToken = res.nextPageToken;
  }

  throw new Error(
    `Contagem incompleta em ${collectionRelPath}: excedido o limite de ${maxPages} páginas (fail-closed).`,
  );
}

export async function beginFirestoreTransaction(idToken: string): Promise<string> {
  const { apiBase } = getFirestoreDbBase();
  const res = await firestoreRequest<{ transaction: string }>(
    `${apiBase}/documents:beginTransaction`,
    idToken,
    {
      method: 'POST',
      body: JSON.stringify({ options: { readWrite: {} } }),
    },
  );
  return res.transaction;
}

export async function rollbackFirestoreTransaction(
  idToken: string,
  transaction: string,
): Promise<void> {
  const { apiBase } = getFirestoreDbBase();
  try {
    await firestoreRequest(`${apiBase}/documents:rollback`, idToken, {
      method: 'POST',
      body: JSON.stringify({ transaction }),
    });
  } catch {
    // Ignore rollback errors
  }
}

export interface FirestoreWriteOp {
  update?: {
    name: string;
    fields: Record<string, FirestoreValue>;
  };
  updateMask?: {
    fieldPaths: string[];
  };
  updateTransforms?: Array<{
    fieldPath: string;
    setToServerValue: 'REQUEST_TIME';
  }>;
  currentDocument?: {
    exists?: boolean;
    updateTime?: string;
  };
}

export async function commitFirestoreTransaction(
  writes: FirestoreWriteOp[],
  idToken: string,
  transaction?: string,
): Promise<void> {
  const { apiBase } = getFirestoreDbBase();
  const body: { writes: FirestoreWriteOp[]; transaction?: string } = { writes };
  if (transaction) {
    body.transaction = transaction;
  }
  await firestoreRequest(`${apiBase}/documents:commit`, idToken, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

// Concurrency lock manager keyed by resource ID (prevents local race conditions across simultaneous HTTP requests)
const activeLocks = new Map<string, Promise<void>>();

export async function withResourceLocks<T>(
  keys: string[],
  fn: () => Promise<T>,
): Promise<T> {
  const sortedKeys = Array.from(new Set(keys)).sort();
  const releaseCallbacks: Array<() => void> = [];

  for (const key of sortedKeys) {
    while (activeLocks.has(key)) {
      await activeLocks.get(key);
    }
    let release!: () => void;
    const promise = new Promise<void>((resolve) => {
      release = resolve;
    });
    activeLocks.set(key, promise);
    releaseCallbacks.push(() => {
      activeLocks.delete(key);
      release();
    });
  }

  try {
    return await fn();
  } finally {
    for (const rel of releaseCallbacks.reverse()) {
      rel();
    }
  }
}
