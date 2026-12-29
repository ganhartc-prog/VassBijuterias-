import { auth } from '../config/firebase';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  code?: string;
  operationType: OperationType;
  path: string | null;
  authContext: {
    isAuthenticated: boolean;
    emailVerified: boolean;
    email?: string | null;
  };
}

function extractFirebaseCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string' && code.trim()) return code.trim();
  }
  return undefined;
}

export function formatFirestoreErrorMessage(info: FirestoreErrorInfo): string {
  const pathLabel = info.path ?? 'desconhecido';
  const authLabel = info.authContext.isAuthenticated
    ? info.authContext.emailVerified
      ? 'sessão autenticada com email verificado'
      : 'sessão autenticada mas email ainda NÃO verificado'
    : 'sem sessão iniciada';

  const normalized = `${info.code ?? ''} ${info.error}`.toLowerCase();
  let hint = '';

  if (normalized.includes('permission-denied') || normalized.includes('insufficient permissions')) {
    if (!info.authContext.isAuthenticated) {
      hint = ' Inicie sessão novamente como administrador autorizado.';
    } else if (!info.authContext.emailVerified) {
      hint = ' Confirme o seu endereço de email antes de voltar a tentar.';
    } else {
      hint =
        ' Verifique se a sua conta consta na allowlist, se as regras Firestore atualizadas já foram publicadas no projeto Firebase e se não está a sobrescrever campos imutáveis (como createdAt).';
    }
  } else if (normalized.includes('unauthenticated')) {
    hint = ' A sua sessão expirou. Volte a iniciar sessão.';
  } else if (normalized.includes('unavailable') || normalized.includes('network')) {
    hint = ' Falha de ligação. Verifique a internet e tente novamente.';
  }

  const codePrefix = info.code ? `[${info.code}] ` : '';
  return `Erro Firestore ${codePrefix}(${info.operationType} em "${pathLabel}" · ${authLabel}): ${info.error}.${hint}`;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const safeErrorText = (() => {
    if (error instanceof Error) return error.message;
    if (typeof error === 'string') return error;
    if (error && typeof error === 'object') {
      const msg = (error as { message?: unknown }).message;
      if (typeof msg === 'string' && msg.trim()) return msg.trim();
      try {
        const serialized = JSON.stringify(error);
        if (serialized && serialized !== '{}') return serialized.slice(0, 320);
      } catch {
        // ignore circular JSON
      }
    }
    return 'Erro Firestore desconhecido.';
  })();

  const errInfo: FirestoreErrorInfo = {
    error: safeErrorText,
    code: extractFirebaseCode(error),
    authContext: {
      isAuthenticated: Boolean(auth.currentUser),
      emailVerified: Boolean(auth.currentUser?.emailVerified),
      email: auth.currentUser?.email ?? null,
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', errInfo);
  throw new Error(formatFirestoreErrorMessage(errInfo));
}
