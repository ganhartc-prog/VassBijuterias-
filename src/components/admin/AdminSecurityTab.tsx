import React, { useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useAuth, type SessionPersistenceMode } from '../../contexts/AuthContext';
import { verifyAdminSessionBackend, type BackendAdminSessionResult } from '../../services/boutiqueService';

export function AdminSecurityTab() {
  const {
    user,
    persistenceMode,
    updateSessionPersistence,
    refreshSessionToken,
    signOut,
  } = useAuth();

  const [checkingBackend, setCheckingBackend] = useState(false);
  const [backendResult, setBackendResult] = useState<BackendAdminSessionResult | null>(null);
  const [revalidating, setRevalidating] = useState(false);

  const handleCheckBackend = async () => {
    setCheckingBackend(true);
    try {
      const res = await verifyAdminSessionBackend();
      setBackendResult(res);
    } finally {
      setCheckingBackend(false);
    }
  };

  const handleRevalidate = async () => {
    setRevalidating(true);
    try {
      await refreshSessionToken();
    } finally {
      setRevalidating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2.5 border-b border-[#FAF5EF] pb-3">
            <ShieldCheck className="w-5 h-5 text-[#C49343]" />
            <div>
              <h2 className="font-display text-xl font-semibold text-[#11100F]">
                Verificação da Sessão Atual
              </h2>
              <p className="text-xs text-[#50382D]">
                Estado real de autenticação e validação de privilégios no servidor.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#FAF5EF] border border-[#EBD5C1] space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#50382D]">Email autenticado</span>
              <span className="font-semibold text-[#11100F]">{user?.email}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#50382D]">Verificação de email Firebase</span>
              <span className="inline-flex items-center gap-1 font-semibold text-[#16A34A]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {user?.emailVerified ? 'Confirmado' : 'Pendente'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#50382D]">UID Firebase</span>
              <span className="font-mono text-[11px] text-[#11100F]">{user?.uid}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#50382D]">Último início de sessão</span>
              <span className="text-[#11100F] tabular-nums">
                {user?.metadata?.lastSignInTime
                  ? new Date(user.metadata.lastSignInTime).toLocaleString('pt-AO')
                  : 'Sessão ativa'}
              </span>
            </div>
          </div>

          {backendResult && (
            <div
              className={`p-3.5 rounded-xl border text-xs ${
                backendResult.authorized
                  ? 'bg-[#ECF8F0] border-[#BCE3C8] text-[#1F6A3C]'
                  : 'bg-[#FDF1EE] border-[#E8BEB4] text-[#7B3B2D]'
              }`}
            >
              Resposta real de <code>GET /api/admin/session</code>:{' '}
              <strong>{backendResult.code}</strong> ({backendResult.email})
            </div>
          )}

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={checkingBackend}
              onClick={() => void handleCheckBackend()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#C49343] text-xs font-semibold text-[#11100F] hover:bg-[#FAF5EF] disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4 text-[#C49343]" />
              <span>{checkingBackend ? 'A verificar...' : 'Testar Sessão no Servidor'}</span>
            </button>
            <button
              type="button"
              disabled={revalidating}
              onClick={() => void handleRevalidate()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#EBD5C1] text-xs font-semibold text-[#11100F] hover:bg-[#FAF5EF] disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${revalidating ? 'animate-spin' : ''}`} />
              <span>Revalidar Token</span>
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#11100F] text-white text-xs font-semibold hover:bg-[#50382D]"
            >
              <LogOut className="w-4 h-4 text-[#E5BD70]" />
              <span>Terminar Sessão</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2.5 border-b border-[#FAF5EF] pb-3">
            <KeyRound className="w-5 h-5 text-[#C49343]" />
            <div>
              <h2 className="font-display text-xl font-semibold text-[#11100F]">
                Políticas de Persistência &amp; Proteção Ativa
              </h2>
              <p className="text-xs text-[#50382D]">
                Controlo de sessão neste navegador e barreiras de segurança ativas.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#50382D]">
              Persistência da Sessão Administrativa
            </p>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  { id: 'local', label: 'Manter neste navegador' },
                  { id: 'session', label: 'Expirar ao fechar separador' },
                ] as Array<{ id: SessionPersistenceMode; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void updateSessionPersistence(opt.id)}
                  className={`px-3 py-2.5 rounded-lg border text-xs font-semibold transition-colors ${
                    persistenceMode === opt.id
                      ? 'border-[#C49343] bg-[#FAF5EF] text-[#11100F]'
                      : 'border-[#EBD5C1] bg-white text-[#50382D] hover:text-[#11100F]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <ul className="space-y-2 text-xs text-[#50382D] pt-2 border-t border-[#FAF5EF]">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
              <span>
                Rotas <code>/admin/*</code> isoladas da loja pública com cabeçalho HTTP{' '}
                <code>X-Robots-Tag: noindex, nofollow</code>.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
              <span>
                Endpoints administrativos protegidos por <code>requireAdminAuth</code> com validação
                do token Firebase e <code>emailVerified == true</code>.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
              <span>
                Rascunhos de Identidade Visual e Assets privados bloqueados ao público pelas regras
                do Firestore.
              </span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
