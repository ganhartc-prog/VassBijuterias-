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
 * Durante a fase atual de desenvolvimento e testes, apenas `rotaao.inc@gmail.com`
 * encontra-se ativo. Para autorizar a proprietária em produção sem alterar a
 * lógica de autenticação, basta ativar o registo correspondente (`active: true`)
 * e sincronizar as regras de segurança do Firebase.
 */
export const AUTHORIZED_ADMINS: readonly AuthorizedAdminEntry[] = [
  {
    email: 'rotaao.inc@gmail.com',
    role: 'test_admin',
    label: 'Administrador de Testes',
    active: true,
    notes: 'Conta exclusiva autorizada durante a fase de desenvolvimento e testes.',
  },
  {
    email: 'ameliaernesto55@gmail.com',
    role: 'store_owner',
    label: 'Proprietária da Boutique (Ativação Futura)',
    active: false,
    notes: 'Inativa durante a fase de testes. Ativar apenas após validação de produção.',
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
