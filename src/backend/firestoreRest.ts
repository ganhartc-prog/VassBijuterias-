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
} {
  const cfg = loadFirebaseAppletConfig();
  const dbId = cfg.firestoreDatabaseId || '(default)';
  const dbPath = `projects/${cfg.projectId}/databases/${dbId}`;
  return {
    dbPath,
    apiBase: `https://firestore.googleapis.com/v1/${dbPath}`,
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

async function firestoreRequest<T>(
  url: string,
  idToken: string,
  init: RequestInit = {},
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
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
    const errObj = parsed as { error?: { message?: string; status?: string } };
    const message =
      errObj?.error?.message || `Erro Firestore (${res.status})`;
    const err = new Error(message) as Error & { statusCode?: number; code?: string };
    err.statusCode = res.status;
    err.code = errObj?.error?.status;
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
  transaction: string,
): Promise<void> {
  const { apiBase } = getFirestoreDbBase();
  await firestoreRequest(`${apiBase}/documents:commit`, idToken, {
    method: 'POST',
    body: JSON.stringify({
      transaction,
      writes,
    }),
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
