import { WHATSAPP_NEW_PHOTOS_NOTICE } from '../config/vassStudioAssets';
import type { StorageProvider } from '../types';

export { WHATSAPP_NEW_PHOTOS_NOTICE };

/**
 * Rota gratuita (0 Kz): o Firebase Storage (plano Blaze pago) está desativado.
 * Todas as fotografias publicadas são servidas diretamente como assets estáticos
 * pelo Cloudflare Workers (/assets/vass-studio/* e /src/assets/images/*).
 */
export async function uploadBoutiqueImage(_params: {
  dataUrl: string;
  provider?: StorageProvider;
  prefix?: string;
}): Promise<string> {
  throw new Error(
    `${WHATSAPP_NEW_PHOTOS_NOTICE}. O carregamento direto (Firebase Storage / plano Blaze) está desativado para manter a loja gratuita (0 Kz). Selecione uma fotografia da Biblioteca de Assets.`,
  );
}
