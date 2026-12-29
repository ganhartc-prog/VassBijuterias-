export type AdminAccountRole = 'test_admin' | 'store_owner' | 'manager';

export interface AuthorizedAdminEntry {
  email: string;
  uid?: string;
  role: AdminAccountRole;
  label: string;
  active: boolean;
  notes?: string;
}

/**
 * Registo centralizado de administradores autorizados da VASS-ACESSÓRIOS.
 *
 * Sincronizado com firestore.rules e storage.rules: apenas estas contas
 * com email verificado (ou UID explicitamente vinculado na allowlist) têm acesso administrativo.
 */
export const AUTHORIZED_ADMINS: readonly AuthorizedAdminEntry[] = [
  {
    email: 'ameliaernesto55@gmail.com',
    role: 'store_owner',
    label: 'Proprietária da Boutique',
    active: true,
    notes: 'Conta principal da proprietária autorizada para gerir catálogo e encomendas.',
  },
  {
    email: 'rotaao.inc@gmail.com',
    uid: 'jedSHVAurPfx13YxcvazDzP2GQ22',
    role: 'manager',
    label: 'Administração Técnica',
    active: true,
    notes: 'Conta Email/Palavra-passe autorizada na allowlist com UID explícito.',
  },
  {
    email: 'domingosfelisminoernesto@gmail.com',
    role: 'manager',
    label: 'Gestão & Suporte',
    active: true,
    notes: 'Conta administrativa autorizada na allowlist.',
  },
] as const;

export const AUTHORIZED_ADMIN_UIDS: readonly string[] = AUTHORIZED_ADMINS
  .filter((entry) => entry.active && typeof entry.uid === 'string' && entry.uid.trim().length > 0)
  .map((entry) => entry.uid!.trim());

export function normalizeAdminEmail(email?: string | null): string {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

export function getAuthorizedAdminRecords(): readonly AuthorizedAdminEntry[] {
  return AUTHORIZED_ADMINS.filter((entry) => entry.active);
}

export function getAuthorizedAdminEmails(): string[] {
  return getAuthorizedAdminRecords().map((entry) => normalizeAdminEmail(entry.email));
}

export function getAuthorizedAdminUids(): string[] {
  return [...AUTHORIZED_ADMIN_UIDS];
}

export function getAdminRecordByEmail(email?: string | null): AuthorizedAdminEntry | null {
  const normalized = normalizeAdminEmail(email);
  if (!normalized) return null;
  const match = AUTHORIZED_ADMINS.find(
    (entry) => entry.active && normalizeAdminEmail(entry.email) === normalized,
  );
  return match ?? null;
}

export function isAuthorizedAdminEmail(email?: string | null): boolean {
  return getAdminRecordByEmail(email) !== null;
}

export function isAuthorizedAdminUidForEmail(uid?: string | null, email?: string | null): boolean {
  const cleanUid = typeof uid === 'string' ? uid.trim() : '';
  const normalizedEmail = normalizeAdminEmail(email);
  if (!cleanUid || !normalizedEmail) return false;
  return AUTHORIZED_ADMINS.some(
    (entry) =>
      entry.active &&
      typeof entry.uid === 'string' &&
      entry.uid.trim() === cleanUid &&
      normalizeAdminEmail(entry.email) === normalizedEmail,
  );
}

export function isAuthorizedAdminIdentity(params: {
  uid?: string | null;
  email?: string | null;
  emailVerified?: boolean | null;
}): boolean {
  if (!isAuthorizedAdminEmail(params.email)) return false;
  if (params.emailVerified === true) return true;
  return isAuthorizedAdminUidForEmail(params.uid, params.email);
}
