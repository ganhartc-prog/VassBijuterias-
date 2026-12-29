import React from 'react';
import { AlertCircle, CheckCircle2, Database, X } from 'lucide-react';
import { INITIAL_CATEGORIES } from '../../config/brand';
import { VASS_STUDIO_PRODUCT_SPECS } from '../../config/vassStudioAssets';

interface AdminSeedConfirmModalProps {
  open: boolean;
  loading: boolean;
  existingCategoryIds: Set<string>;
  existingProductIds: Set<string>;
  existingProductSkus: Set<string>;
  onCancel: () => void;
  onConfirm: () => void;
}

export function AdminSeedConfirmModal({
  open,
  loading,
  existingCategoryIds,
  existingProductIds,
  existingProductSkus,
  onCancel,
  onConfirm,
}: AdminSeedConfirmModalProps) {
  if (!open) return null;

  const missingCategories = INITIAL_CATEGORIES.filter((c) => !existingCategoryIds.has(c.id));
  const missingVassProducts = VASS_STUDIO_PRODUCT_SPECS.filter(
    (p) =>
      !existingProductIds.has(p.id) &&
      !existingProductSkus.has(p.sku.toUpperCase()),
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#11100F]/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="seed-confirm-title"
      onClick={() => {
        if (!loading) onCancel();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-white border border-[#EBD5C1] rounded-2xl p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#FAF5EF] border border-[#EBD5C1] flex items-center justify-center shrink-0">
              <Database className="w-5 h-5 text-[#9A6B22]" />
            </div>
            <div>
              <h3
                id="seed-confirm-title"
                className="font-display text-xl font-semibold text-[#11100F]"
              >
                Inicializar Peças VASS-001..007
              </h3>
              <p className="text-xs text-[#50382D]">
                Operação idempotente — não altera MOD-01..07 nem duplica registos
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            aria-label="Fechar janela"
            className="p-1.5 rounded-lg text-[#50382D] hover:bg-[#FAF5EF] hover:text-[#11100F] disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-sm text-[#50382D]">
          <p>
            Esta ação cria apenas os registos <strong className="text-[#11100F]">em falta</strong> no
            Firestore. Todas as peças já existentes (incluindo{' '}
            <strong className="text-[#11100F]">MOD-01..07</strong> em produção) serão{' '}
            <strong className="text-[#11100F]">preservadas sem alteração</strong>.
          </p>

          <ul className="space-y-2 rounded-xl bg-[#FAF5EF] border border-[#EBD5C1] p-4 text-xs">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
              <span>
                <strong className="text-[#11100F]">
                  {missingCategories.length} categoria(s) em falta
                </strong>{' '}
                (de {INITIAL_CATEGORIES.length} categorias base).
                {missingCategories.length === 0 && ' Todas já existem.'}
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
              <span>
                <strong className="text-[#11100F]">
                  {missingVassProducts.length} peça(s) de estúdio VASS em falta
                </strong>{' '}
                (VASS-001 a VASS-007, incluindo 2 ângulos em VASS-004), guardadas como{' '}
                <strong className="text-[#11100F]">ocultas</strong>, preço sob confirmação, sem
                preço nem stock inventados.
                {missingVassProducts.length === 0 && ' Todas já existem.'}
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
              <span>
                <strong className="text-[#11100F]">Definições gerais</strong> (
                <code className="text-[11px]">storeSettings/general</code>) apenas se ainda não
                existirem.
              </span>
            </li>
          </ul>

          {missingVassProducts.length > 0 && (
            <div className="rounded-xl border border-[#EBD5C1] p-3 text-[11px] space-y-1 max-h-36 overflow-y-auto">
              <p className="font-semibold text-[#11100F]">Peças a criar (ocultas):</p>
              {missingVassProducts.map((item) => (
                <p key={item.id} className="text-[#50382D]">
                  <span className="font-mono text-[#9A6B22] font-semibold">{item.sku}</span> ·{' '}
                  {item.name} ({item.categoryName})
                </p>
              ))}
            </div>
          )}

          <div className="flex items-start gap-2 rounded-xl bg-[#FAF5EF] border border-[#C49343]/50 p-3 text-xs text-[#50382D]">
            <AlertCircle className="w-4 h-4 text-[#9A6B22] shrink-0 mt-0.5" />
            <span>
              As fotos são servidas diretamente pelo Cloudflare (0 Kz, sem Firebase Storage).
              Depois de preencher preço e stock reais, marque cada peça como confirmada e ativa.
            </span>
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="px-4 py-2.5 rounded-lg border border-[#EBD5C1] text-xs font-semibold text-[#50382D] hover:text-[#11100F] hover:bg-[#FAF5EF] disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className="px-5 py-2.5 rounded-lg bg-[#11100F] text-[#FAF5EF] text-xs font-semibold hover:bg-[#50382D] disabled:opacity-60 inline-flex items-center justify-center gap-2"
          >
            <Database className="w-3.5 h-3.5 text-[#E5BD70]" />
            <span>{loading ? 'A inicializar...' : 'Confirmar e Inicializar'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
