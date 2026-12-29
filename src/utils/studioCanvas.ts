import { BRAND_INFO, STUDIO_EXPORT_FORMATS, STUDIO_SCENES } from '../config/brand';
import type { CampaignFormat, Product, StudioSceneOption } from '../types';
import { formatProductPriceLabel, isPricePending } from './formatters';

export interface StudioPosterConfig {
  format: CampaignFormat;
  headline: string;
  product: Product | null;
  visualSourceUrl: string | null;
  proceduralScene: StudioSceneOption | null;
  includePrice: boolean;
  darkAccentFrame: boolean;
}

export function getExportFormatMeta(format: CampaignFormat) {
  const match = STUDIO_EXPORT_FORMATS.find((f) => f.id === format);
  if (match) return match;
  if (format === 'story_1080_1920') {
    return {
      id: format,
      label: 'Story Vertical (9:16)',
      channel: 'WhatsApp / IG',
      ratioLabel: '9:16',
      width: 1080,
      height: 1920,
    };
  }
  if (format === 'landscape_1200_628') {
    return {
      id: format,
      label: 'Horizontal (1.91:1)',
      channel: 'Facebook',
      ratioLabel: '1.91:1',
      width: 1200,
      height: 628,
    };
  }
  return {
    id: format,
    label: 'Quadrado (1:1)',
    channel: 'Loja / IG',
    ratioLabel: '1:1',
    width: 1080,
    height: 1080,
  };
}

function drawProceduralSceneBackground(
  ctx: CanvasRenderingContext2D,
  scene: StudioSceneOption,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const [c0, c1, c2] = scene.backdropPalette;
  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0, c0);
  grad.addColorStop(0.55, c1);
  grad.addColorStop(1, c2);
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Subtle architectural light glow simulating silk / organza folds
  const rad = ctx.createRadialGradient(
    x + w * 0.35,
    y + h * 0.3,
    w * 0.05,
    x + w * 0.5,
    y + h * 0.5,
    w * 0.72,
  );
  rad.addColorStop(0, 'rgba(255, 255, 255, 0.52)');
  rad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = rad;
  ctx.fillRect(x, y, w, h);
}

export function renderStudioPosterCanvas(
  canvas: HTMLCanvasElement,
  config: StudioPosterConfig,
): Promise<void> {
  return new Promise((resolve) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      resolve();
      return;
    }

    const meta = getExportFormatMeta(config.format);
    canvas.width = meta.width;
    canvas.height = meta.height;

    const isLandscape = meta.width > meta.height;
    const isStory = meta.height / meta.width > 1.5;

    const drawPoster = (img: HTMLImageElement | null) => {
      const dark = config.darkAccentFrame;
      const bgGrad = ctx.createLinearGradient(0, 0, meta.width, meta.height);
      if (dark) {
        bgGrad.addColorStop(0, '#11100F');
        bgGrad.addColorStop(0.6, '#1D1917');
        bgGrad.addColorStop(1, '#11100F');
      } else {
        bgGrad.addColorStop(0, '#FAF5EF');
        bgGrad.addColorStop(0.55, '#EFE1D1');
        bgGrad.addColorStop(1, '#FAF5EF');
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, meta.width, meta.height);

      // Editorial border line
      ctx.strokeStyle = '#C49343';
      ctx.lineWidth = 3;
      ctx.strokeRect(32, 32, meta.width - 64, meta.height - 64);

      const photoX = isLandscape ? 68 : 84;
      const photoY = isLandscape ? 68 : isStory ? 185 : 148;
      const photoW = isLandscape ? meta.width * 0.45 : meta.width - 168;
      const photoH = isLandscape
        ? meta.height - 136
        : isStory
          ? meta.height * 0.48
          : meta.height * 0.52;

      ctx.save();
      ctx.beginPath();
      ctx.rect(photoX, photoY, photoW, photoH);
      ctx.clip();

      if (img) {
        const scale = Math.max(photoW / img.width, photoH / img.height);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        const offsetX = photoX + (photoW - drawW) / 2;
        const offsetY = photoY + (photoH - drawH) / 2;
        ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
      } else if (config.proceduralScene) {
        drawProceduralSceneBackground(ctx, config.proceduralScene, photoX, photoY, photoW, photoH);
      } else {
        drawProceduralSceneBackground(ctx, STUDIO_SCENES[4], photoX, photoY, photoW, photoH);
      }
      ctx.restore();

      ctx.strokeStyle = dark ? 'rgba(229, 189, 112, 0.4)' : 'rgba(196, 147, 67, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(photoX, photoY, photoW, photoH);

      // Five-sphere VASS signature ornament
      const centerX = isLandscape ? meta.width * 0.73 : meta.width / 2;
      const sphereY = isLandscape ? 105 : isStory ? 112 : 90;
      const radii = [6, 8, 12, 8, 6];
      const offsets = [-44, -22, 0, 22, 44];
      radii.forEach((r, idx) => {
        ctx.beginPath();
        ctx.arc(centerX + offsets[idx], sphereY, r, 0, Math.PI * 2);
        ctx.fillStyle = idx === 2 ? '#C49343' : '#E5BD70';
        ctx.fill();
      });

      // Editorial headline (real app typography)
      const textStartY = isLandscape ? 190 : photoY + photoH + (isStory ? 105 : 78);
      const maxTextW = isLandscape ? meta.width * 0.42 : meta.width - 156;

      ctx.textAlign = 'center';
      ctx.fillStyle = dark ? '#FAF5EF' : '#11100F';
      ctx.font = `600 ${isLandscape ? 38 : isStory ? 48 : 42}px "Playfair Display", Georgia, serif`;

      const words = (config.headline || BRAND_INFO.slogan).split(' ');
      const lines: string[] = [];
      let line = '';
      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (ctx.measureText(candidate).width > maxTextW && line) {
          lines.push(line);
          line = word;
        } else {
          line = candidate;
        }
      }
      if (line) lines.push(line);

      const lineHeight = isStory ? 58 : 48;
      lines.slice(0, 3).forEach((ln, idx) => {
        ctx.fillText(ln, centerX, textStartY + idx * lineHeight);
      });

      // Product Name & Price in Kz (real app data — never renders 0 Kz)
      const infoY = textStartY + Math.min(lines.length, 3) * lineHeight + 28;
      if (config.product) {
        ctx.fillStyle = dark ? '#EBD5C1' : '#50382D';
        ctx.font = `italic ${isStory ? 34 : 29}px "Cormorant Garamond", Georgia, serif`;
        const canShowPrice = config.includePrice && !isPricePending(config.product);
        const subtitle = canShowPrice
          ? `${config.product.name} · ${formatProductPriceLabel(config.product)}`
          : config.product.name;
        ctx.fillText(subtitle.slice(0, 56), centerX, infoY);
      }

      // Brand Footer Signature
      const footerTopY = meta.height - (isStory ? 132 : 96);
      ctx.fillStyle = dark ? '#FFFFFF' : '#11100F';
      ctx.font = `600 ${isLandscape ? 22 : 25}px "Playfair Display", Georgia, serif`;
      ctx.fillText(BRAND_INFO.name, centerX, footerTopY);

      ctx.fillStyle = '#C49343';
      ctx.font = '600 17px Inter, sans-serif';
      ctx.fillText(
        `CAÁLA, HUAMBO · ${BRAND_INFO.whatsappDisplay}`,
        centerX,
        footerTopY + 32,
      );

      resolve();
    };

    const src =
      config.visualSourceUrl ||
      (config.proceduralScene?.imageUrl ?? null);

    if (!src) {
      drawPoster(null);
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => drawPoster(img);
    img.onerror = () => drawPoster(null);
    img.src = src;
  });
}
