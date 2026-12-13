import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { verifyImageMagicBytes } from './imageMagic.ts';

export { verifyImageMagicBytes };

export const MEDIA_UPLOAD_DIR = path.resolve(process.cwd(), 'public', 'uploads');

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB

export function ensureUploadDir(): void {
  if (!fs.existsSync(MEDIA_UPLOAD_DIR)) {
    fs.mkdirSync(MEDIA_UPLOAD_DIR, { recursive: true });
  }
}

export function saveBase64MediaFile(params: {
  dataUrl: string;
  prefix?: string;
}): { filename: string; publicUrl: string; bytes: number } {
  ensureUploadDir();

  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
    params.dataUrl.trim(),
  );
  if (!match) {
    throw new Error('Formato de imagem inválido. Utilize JPEG, PNG ou WebP.');
  }

  const mime = match[1].toLowerCase();
  const ext = ALLOWED_MIME_TO_EXT[mime];
  if (!ext) {
    throw new Error('Tipo MIME não permitido.');
  }

  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    throw new Error('Tamanho da imagem deve estar entre 1 byte e 4 MB.');
  }
  if (!verifyImageMagicBytes(buffer, mime)) {
    throw new Error('Assinatura binária da imagem inválida ou adulterada.');
  }

  const safePrefix = (params.prefix ?? 'vass')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 24);
  const randomId = crypto.randomBytes(6).toString('hex');
  const filename = `${safePrefix || 'vass'}_${Date.now()}_${randomId}${ext}`;

  const resolvedPath = path.resolve(MEDIA_UPLOAD_DIR, filename);
  if (!resolvedPath.startsWith(MEDIA_UPLOAD_DIR + path.sep)) {
    throw new Error('Caminho de ficheiro inválido.');
  }

  fs.writeFileSync(resolvedPath, buffer);
  return {
    filename,
    publicUrl: `/uploads/${filename}`,
    bytes: buffer.length,
  };
}
