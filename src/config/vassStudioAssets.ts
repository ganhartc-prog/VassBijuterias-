import type { Product } from '../types';

export const WHATSAPP_NEW_PHOTOS_NOTICE =
  'Fotos novas: enviar por WhatsApp para tratamento e publicação';

export const ZERO_COST_ASSETS_NOTE =
  'As fotografias são servidas diretamente pelo Cloudflare (0 Kz, sem Firebase Storage nem plano Blaze).';

export interface VassStudioPhotoAsset {
  id: string;
  code: 'VASS-001' | 'VASS-002' | 'VASS-003' | 'VASS-004' | 'VASS-005' | 'VASS-006' | 'VASS-007';
  filename: string;
  title: string;
  label: string;
  categoryId: 'brincos' | 'argolas';
  categoryName: 'Brincos' | 'Argolas';
  role: 'primary' | 'secondary_angle';
  url: string;
  alt: string;
  notes: string;
}

/**
 * As 8 fotografias profissionais de estúdio incluídas na app e servidas gratuitamente
 * pelo Cloudflare Workers Static Assets (/assets/vass-studio/*).
 * O modelo VASS-004 (Discos Duplos) inclui foto principal e segundo ângulo.
 */
export const VASS_STUDIO_PHOTO_ASSETS: VassStudioPhotoAsset[] = [
  {
    id: 'asset-vass-001-principal',
    code: 'VASS-001',
    filename: 'brinco-turquesa-estudio.jpg',
    title: 'Brincos Círculo Turquesa Dourados',
    label: 'VASS-001 · Brincos Círculo Turquesa Dourados (Principal)',
    categoryId: 'brincos',
    categoryName: 'Brincos',
    role: 'primary',
    url: '/assets/vass-studio/brinco-turquesa-estudio.jpg',
    alt: 'Brincos Círculo Turquesa Dourados — foto de estúdio VASS-001',
    notes: 'Foto de estúdio oficial — topo dourado liso, aro trançado e centro turquesa translúcido.',
  },
  {
    id: 'asset-vass-002-principal',
    code: 'VASS-002',
    filename: 'brinco-gota-dourada-estudio.jpg',
    title: 'Brincos Gota Dourada',
    label: 'VASS-002 · Brincos Gota Dourada (Principal)',
    categoryId: 'brincos',
    categoryName: 'Brincos',
    role: 'primary',
    url: '/assets/vass-studio/brinco-gota-dourada-estudio.jpg',
    alt: 'Brincos Gota Dourada — foto de estúdio VASS-002',
    notes: 'Foto de estúdio oficial — formato gota volumosa dourada com brilho espelhado.',
  },
  {
    id: 'asset-vass-003-principal',
    code: 'VASS-003',
    filename: 'brinco-ninho-perola-estudio.jpg',
    title: 'Brincos Ninho Dourado com Pérola',
    label: 'VASS-003 · Brincos Ninho Dourado com Pérola (Principal)',
    categoryId: 'brincos',
    categoryName: 'Brincos',
    role: 'primary',
    url: '/assets/vass-studio/brinco-ninho-perola-estudio.jpg',
    alt: 'Brincos Ninho Dourado com Pérola — foto de estúdio VASS-003',
    notes: 'Foto de estúdio oficial — esfera dourada superior e gaiola em fio dourado com pérola interior.',
  },
  {
    id: 'asset-vass-004-principal',
    code: 'VASS-004',
    filename: 'brinco-discos-duplos-estudio.jpg',
    title: 'Brincos Discos Duplos Dourados',
    label: 'VASS-004 · Brincos Discos Duplos Dourados (Foto Principal)',
    categoryId: 'brincos',
    categoryName: 'Brincos',
    role: 'primary',
    url: '/assets/vass-studio/brinco-discos-duplos-estudio.jpg',
    alt: 'Brincos Discos Duplos Dourados — foto principal de estúdio VASS-004',
    notes: 'Foto principal de estúdio — dois discos dourados articulados em vista frontal.',
  },
  {
    id: 'asset-vass-004-angulo',
    code: 'VASS-004',
    filename: 'brinco-discos-duplos-angulo-estudio.jpg',
    title: 'Brincos Discos Duplos Dourados (2º ângulo)',
    label: 'VASS-004 · Brincos Discos Duplos Dourados (2º Ângulo)',
    categoryId: 'brincos',
    categoryName: 'Brincos',
    role: 'secondary_angle',
    url: '/assets/vass-studio/brinco-discos-duplos-angulo-estudio.jpg',
    alt: 'Brincos Discos Duplos Dourados — segundo ângulo de estúdio VASS-004',
    notes: 'Segundo ângulo de estúdio do mesmo modelo VASS-004 para a galeria do produto.',
  },
  {
    id: 'asset-vass-005-principal',
    code: 'VASS-005',
    filename: 'argolas-triplas-estudio.jpg',
    title: 'Argolas Triplas Douradas',
    label: 'VASS-005 · Argolas Triplas Douradas (Principal)',
    categoryId: 'argolas',
    categoryName: 'Argolas',
    role: 'primary',
    url: '/assets/vass-studio/argolas-triplas-estudio.jpg',
    alt: 'Argolas Triplas Douradas — foto de estúdio VASS-005',
    notes: 'Foto de estúdio oficial — argolas compactas de perfil triplo polido dourado.',
  },
  {
    id: 'asset-vass-006-principal',
    code: 'VASS-006',
    filename: 'brinco-branco-perola-estudio.jpg',
    title: 'Brincos Brancos com Pérola',
    label: 'VASS-006 · Brincos Brancos com Pérola (Principal)',
    categoryId: 'brincos',
    categoryName: 'Brincos',
    role: 'primary',
    url: '/assets/vass-studio/brinco-branco-perola-estudio.jpg',
    alt: 'Brincos Brancos com Pérola — foto de estúdio VASS-006',
    notes: 'Foto de estúdio oficial — placa oval branca com aro fino dourado e esfera pérola inferior.',
  },
  {
    id: 'asset-vass-007-principal',
    code: 'VASS-007',
    filename: 'argolas-ovais-estudio.jpg',
    title: 'Argolas Ovais Douradas',
    label: 'VASS-007 · Argolas Ovais Douradas (Principal)',
    categoryId: 'argolas',
    categoryName: 'Argolas',
    role: 'primary',
    url: '/assets/vass-studio/argolas-ovais-estudio.jpg',
    alt: 'Argolas Ovais Douradas — foto de estúdio VASS-007',
    notes: 'Foto de estúdio oficial — argolas ovais alongadas em tubo liso dourado.',
  },
];

export interface VassStudioSeedSpec {
  id: string;
  sku: VassStudioPhotoAsset['code'];
  name: string;
  categoryId: 'brincos' | 'argolas';
  categoryName: 'Brincos' | 'Argolas';
  description: string;
  imageUrl: string;
  galleryUrls: string[];
}

export const VASS_STUDIO_PRODUCT_SPECS: VassStudioSeedSpec[] = [
  {
    id: 'vass-001-brincos-circulo-turquesa-dourados',
    sku: 'VASS-001',
    name: 'Brincos Círculo Turquesa Dourados',
    categoryId: 'brincos',
    categoryName: 'Brincos',
    description:
      'Brincos dourados com disco liso no topo, aro circular trançado e centro translúcido em tom turquesa. Preço e stock sob confirmação da proprietária.',
    imageUrl: '/assets/vass-studio/brinco-turquesa-estudio.jpg',
    galleryUrls: ['/assets/vass-studio/brinco-turquesa-estudio.jpg'],
  },
  {
    id: 'vass-002-brincos-gota-dourada',
    sku: 'VASS-002',
    name: 'Brincos Gota Dourada',
    categoryId: 'brincos',
    categoryName: 'Brincos',
    description:
      'Brincos em formato gota volumosa com acabamento dourado liso e espelhado. Preço e stock sob confirmação da proprietária.',
    imageUrl: '/assets/vass-studio/brinco-gota-dourada-estudio.jpg',
    galleryUrls: ['/assets/vass-studio/brinco-gota-dourada-estudio.jpg'],
  },
  {
    id: 'vass-003-brincos-ninho-dourado-perola',
    sku: 'VASS-003',
    name: 'Brincos Ninho Dourado com Pérola',
    categoryId: 'brincos',
    categoryName: 'Brincos',
    description:
      'Brincos com esfera dourada polida no topo e pendente em gaiola de fio dourado com pérola interior. Preço e stock sob confirmação da proprietária.',
    imageUrl: '/assets/vass-studio/brinco-ninho-perola-estudio.jpg',
    galleryUrls: ['/assets/vass-studio/brinco-ninho-perola-estudio.jpg'],
  },
  {
    id: 'vass-004-brincos-discos-duplos-dourados',
    sku: 'VASS-004',
    name: 'Brincos Discos Duplos Dourados',
    categoryId: 'brincos',
    categoryName: 'Brincos',
    description:
      'Brincos articulados de discos duplos em tom dourado polido (inclui 2 ângulos reais de estúdio). Preço e stock sob confirmação da proprietária.',
    imageUrl: '/assets/vass-studio/brinco-discos-duplos-estudio.jpg',
    galleryUrls: [
      '/assets/vass-studio/brinco-discos-duplos-estudio.jpg',
      '/assets/vass-studio/brinco-discos-duplos-angulo-estudio.jpg',
    ],
  },
  {
    id: 'vass-005-argolas-triplas-douradas',
    sku: 'VASS-005',
    name: 'Argolas Triplas Douradas',
    categoryId: 'argolas',
    categoryName: 'Argolas',
    description:
      'Argolas compactas de perfil triplo arredondado em acabamento dourado polido. Preço e stock sob confirmação da proprietária.',
    imageUrl: '/assets/vass-studio/argolas-triplas-estudio.jpg',
    galleryUrls: ['/assets/vass-studio/argolas-triplas-estudio.jpg'],
  },
  {
    id: 'vass-006-brincos-brancos-perola',
    sku: 'VASS-006',
    name: 'Brincos Brancos com Pérola',
    categoryId: 'brincos',
    categoryName: 'Brincos',
    description:
      'Brincos com topo oval branco emoldurado em filete fino dourado e pendente de pérola branca. Preço e stock sob confirmação da proprietária.',
    imageUrl: '/assets/vass-studio/brinco-branco-perola-estudio.jpg',
    galleryUrls: ['/assets/vass-studio/brinco-branco-perola-estudio.jpg'],
  },
  {
    id: 'vass-007-argolas-ovais-douradas',
    sku: 'VASS-007',
    name: 'Argolas Ovais Douradas',
    categoryId: 'argolas',
    categoryName: 'Argolas',
    description:
      'Argolas ovais alongadas em tubo liso dourado polido. Preço e stock sob confirmação da proprietária.',
    imageUrl: '/assets/vass-studio/argolas-ovais-estudio.jpg',
    galleryUrls: ['/assets/vass-studio/argolas-ovais-estudio.jpg'],
  },
];

/**
 * Constrói os 7 produtos VASS-001..007 como rascunhos OCULTOS, preço sob confirmação,
 * sem preço nem stock inventados, prontos para a proprietária completar e ativar.
 */
export function buildVassStudioSeedProducts(): Product[] {
  return VASS_STUDIO_PRODUCT_SPECS.map((spec) => ({
    id: spec.id,
    sku: spec.sku,
    name: spec.name,
    categoryId: spec.categoryId,
    categoryName: spec.categoryName,
    description: spec.description,
    priceAoa: 0,
    stock: 0,
    imageUrl: spec.imageUrl,
    galleryUrls: spec.galleryUrls,
    featured: false,
    isNew: false,
    isBestSeller: false,
    salesCount: 0,
    isPromotion: false,
    isOwnerSuggestion: false,
    ownerConfirmed: false,
    active: false,
    material: '',
  }));
}
