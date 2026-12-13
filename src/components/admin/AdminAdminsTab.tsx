import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Lock, ShieldCheck, UserCog } from 'lucide-react';
import { AUTHORIZED_ADMINS } from '../../config/admins';
import { useAuth } from '../../contexts/AuthContext';
import { fetchAdminMarkersAdmin } from '../../services/boutiqueService';
import type { AdminMarkerRecord } from '../../types';

export function AdminAdminsTab() {
  const { user } = useAuth();
  const [markers, setMarkers] = useState<AdminMarkerRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetchAdminMarkersAdmin();
        if (active) setMarkers(res);
      } catch {
        // Sem marcadores extra no Firestore; configuração centralizada continua autoritativa
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-4">
        <div className="flex items-start gap-3 border-b border-[#FAF5EF] pb-4">
          <UserCog className="w-5 h-5 text-[#C49343] shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-xl font-semibold text-[#11100F]">
              Registo Centralizado de Administradores Autorizados
            </h2>
            <p className="text-xs text-[#50382D] mt-0.5">
              A lista abaixo é validada simultaneamente no servidor Express e nas regras de
              segurança do Firestore/Storage. Apenas contas ativas com email verificado podem
              aceder ao painel.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {AUTHORIZED_ADMINS.map((entry) => {
            const isCurrentUser = user?.email?.toLowerCase() === entry.email.toLowerCase();
            return (
              <div
                key={entry.email}
                className={`p-5 rounded-xl border space-y-3 ${
                  entry.active
                    ? 'border-[#C49343] bg-[#FAF5EF]/60'
                    : 'border-[#EBD5C1] bg-white opacity-90'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#50382D]">
                    {entry.label}
                  </span>
                  {entry.active ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#16A34A]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Ativo em Testes
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#8B5A12]">
                      <Clock className="w-3.5 h-3.5" />
                      Preparado para Produção
                    </span>
                  )}
                </div>

                <div>
                  <p className="text-base font-semibold text-[#11100F] break-all">
                    {entry.email}
                  </p>
                  <p className="text-xs text-[#50382D] mt-1">
                    Perfil: <strong>{entry.role}</strong>
                    {isCurrentUser && ' · Sessão iniciada neste dispositivo'}
                  </p>
                </div>

                {!entry.active && (
                  <p className="text-[11px] text-[#50382D] bg-[#FAF5EF] p-2.5 rounded-lg border border-[#EBD5C1]">
                    Conta bloqueada durante a fase de testes. A ativação para produção será
                    efetuada explicitamente na configuração centralizada e nas regras do Firebase.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#C49343]" />
          <h3 className="font-display text-lg font-semibold text-[#11100F]">
            Marcadores Administrativos no Firestore (/admins)
          </h3>
        </div>
        {loading ? (
          <p className="text-xs text-[#50382D]">A consultar coleção /admins...</p>
        ) : markers.length === 0 ? (
          <p className="text-xs text-[#50382D]">
            Autorização atualmente aplicada através da lista centralizada e validada pelo backend.
          </p>
        ) : (
          <div className="space-y-2">
            {markers.map((m) => (
              <div
                key={m.uid}
                className="p-3 rounded-xl border border-[#EBD5C1] bg-[#FAF5EF]/40 flex items-center justify-between text-xs"
              >
                <div>
                  <p className="font-semibold text-[#11100F]">{m.email}</p>
                  <p className="text-[11px] font-mono text-[#50382D]">UID: {m.uid}</p>
                </div>
                <span className="inline-flex items-center gap-1 font-semibold text-[#16A34A]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {m.active ? `${m.role} ativo` : 'Inativo'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
