import { getApp } from 'firebase/app';
import { getDownloadURL, getStorage, ref, uploadString } from 'firebase/storage';
import { getApiUrl } from '../config/api';
import { isAuthorizedAdminEmail } from '../config/admins';
import { auth } from '../config/firebase';
import type { StorageProvider } from '../types';

export async function uploadBoutiqueImage(params: {
  dataUrl: string;
  provider: StorageProvider;
  prefix?: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !isAuthorizedAdminEmail(user.email)) {
    throw new Error(
      'É necessário iniciar sessão como administrador autorizado com email verificado para carregar imagens.',
    );
  }

  if (params.provider === 'firebase_storage') {
    const mimeMatch = /^data:(image\/(?:png|jpeg|jpg|webp));base64,/i.exec(params.dataUrl.trim());
    if (!mimeMatch) {
      throw new Error('Formato de imagem inválido. Utilize PNG, JPEG ou WebP.');
    }
    const mime = mimeMatch[1].toLowerCase();
    const ext = mime === 'image/webp' ? 'webp' : mime === 'image/png' ? 'png' : 'jpg';
    const storage = getStorage(getApp());
    const safePrefix = (params.prefix ?? 'vass').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
    const fileRef = ref(storage, `vass-acessorios/${safePrefix || 'vass'}_${Date.now()}.${ext}`);
    await uploadString(fileRef, params.dataUrl, 'data_url');
    return await getDownloadURL(fileRef);
  }

  const token = await user.getIdToken();
  const response = await fetch(getApiUrl('/api/media/upload'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      dataUrl: params.dataUrl,
      prefix: params.prefix ?? 'vass',
    }),
  });

  const payload = (await response.json()) as { publicUrl?: string; error?: string };
  if (!response.ok || !payload.publicUrl) {
    throw new Error(payload.error ?? 'Falha ao guardar imagem no servidor.');
  }
  return payload.publicUrl;
}
