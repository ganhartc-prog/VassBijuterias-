export type AdminAccountRole = 'test_admin' | 'store_owner' | 'manager';

export interface AuthorizedAdminEntry {
  email: string;
  role: AdminAccountRole;
  label: string;
  active: boolean;
  notes?: string;
}

/**
 * Registo centralizado de administradores autorizados da VASS-ACESSÓRIOS.
 *
 * Sincronizado com firestore.rules e storage.rules: apenas estas contas
 * com email verificado têm acesso de escrita administrativa.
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
    role: 'manager',
    label: 'Administração Técnica',
    active: true,
    notes: 'Conta administrativa autorizada na allowlist.',
  },
  {
    email: 'domingosfelisminoernesto@gmail.com',
    role: 'manager',
    label: 'Gestão & Suporte',
    active: true,
    notes: 'Conta administrativa autorizada na allowlist.',
  },
] as const;

export function normalizeAdminEmail(email?: string | null): string {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

export function getAuthorizedAdminRecords(): readonly AuthorizedAdminEntry[] {
  return AUTHORIZED_ADMINS.filter((entry) => entry.active);
}

export function getAuthorizedAdminEmails(): string[] {
  return getAuthorizedAdminRecords().map((entry) => normalizeAdminEmail(entry.email));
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
