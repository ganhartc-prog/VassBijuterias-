import { CATALOG_COMPOSITION_STYLES } from '../config/realProductCatalog';
import type { CatalogCompositionStyle } from '../types';

export interface CatalogCompositionInput {
  sourceImageUrl: string;
  macroImageUrl?: string;
  style: CatalogCompositionStyle;
  width?: number;
  height?: number;
}

function loadImageSafe(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * Gera determinísticamente uma pré-visualização ou composição editorial (4:3 ou 1:1)
 * preservando integralmente os brincos reais fotografados sem alterar forma, cor, pedras ou detalhes.
 */
export async function renderDeterministicCatalogComposition(
  canvas: HTMLCanvasElement,
  input: CatalogCompositionInput,
): Promise<string | null> {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const w = input.width ?? 1000;
  const h = input.height ?? 750;
  canvas.width = w;
  canvas.height = h;

  const styleMeta =
    CATALOG_COMPOSITION_STYLES.find((s) => s.id === input.style) ??
    CATALOG_COMPOSITION_STYLES[0];

  const targetPhotoUrl =
    input.style === 'macro_detalhes' && input.macroImageUrl
      ? input.macroImageUrl
      : input.sourceImageUrl;

  const [photoImg, sceneImg] = await Promise.all([
    loadImageSafe(targetPhotoUrl),
    styleMeta.sceneAssetKey ? loadImageSafe(styleMeta.sceneAssetKey) : Promise.resolve(null),
  ]);

  if (!photoImg) return null;

  // 1. Fundo Editorial (cenário real de seda/mármore/champagne ou gradiente cálido)
  if (sceneImg) {
    const bgScale = Math.max(w / sceneImg.width, h / sceneImg.height);
    const bgW = sceneImg.width * bgScale;
    const bgH = sceneImg.height * bgScale;
    ctx.drawImage(sceneImg, (w - bgW) / 2, (h - bgH) / 2, bgW, bgH);
    // Suave véu luminoso para manter foco absoluto na joia real
    ctx.fillStyle =
      input.style === 'seda_dourada'
        ? 'rgba(250, 245, 239, 0.24)'
        : 'rgba(250, 245, 239, 0.34)';
    ctx.fillRect(0, 0, w, h);
  } else {
    const [c0, c1, c2] = styleMeta.backdropPalette;
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.08, w * 0.5, h * 0.5, w * 0.72);
    grad.addColorStop(0, c0);
    grad.addColorStop(0.6, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  // 2. Moldura arquitetónica fina
  ctx.strokeStyle =
    input.style === 'seda_dourada' ? 'rgba(196, 147, 67, 0.55)' : 'rgba(235, 213, 193, 0.9)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  // 3. Posicionamento fiel da fotografia real sem corte destrutivo ou distorção
  const padding = input.style === 'macro_detalhes' ? 42 : 76;
  const maxCardW = w - padding * 2;
  const maxCardH = h - padding * 2;
  const scale = Math.min(maxCardW / photoImg.width, maxCardH / photoImg.height);
  const drawW = Math.round(photoImg.width * scale);
  const drawH = Math.round(photoImg.height * scale);
  const drawX = Math.round((w - drawW) / 2);
  const drawY = Math.round((h - drawH) / 2);

  // Sombra editorial suave sob o cartão/fotografia da peça
  ctx.save();
  ctx.shadowColor = 'rgba(80, 56, 45, 0.22)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = '#FAF5EF';
  ctx.fillRect(drawX, drawY, drawW, drawH);
  ctx.restore();

  ctx.drawImage(photoImg, drawX, drawY, drawW, drawH);

  // Filete dourado subtil ao redor da fotografia real
  ctx.strokeStyle =
    input.style === 'seda_dourada' ? '#C49343' : 'rgba(196, 147, 67, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(drawX, drawY, drawW, drawH);

  try {
    return canvas.toDataURL('image/jpeg', 0.9);
  } catch {
    return null;
  }
}
