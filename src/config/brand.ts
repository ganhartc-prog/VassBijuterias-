import type { Category, HeroSlideConfig, Product } from '../types';
import { getAuthorizedAdminEmails } from './admins';
import { buildRealCatalogSeedProducts } from './realProductCatalog';

export const BRAND_INFO = {
  name: 'VASS-ACESSÓRIOS',
  scriptName: 'Vass-Acessórios',
  secondaryLabel: 'VENDA DE BIJUTERIAS',
  slogan: 'Elegância em cada detalhe.',
  heroSubtitle: 'Bijuterias e acessórios femininos para realçar a sua beleza.',
  location: 'Caála, província do Huambo, Angola',
  city: 'Caála',
  province: 'Huambo',
  country: 'Angola',
  currencyCode: 'AOA' as const,
  currencySymbol: 'Kz',
  whatsappDisplay: '+244 944 002 965',
  whatsappDigits: '244944002965',
  email: 'ameliaernesto55@gmail.com',
  adminEmails: getAuthorizedAdminEmails(),
  paymentMethods: [
    {
      id: 'multicaixa_express' as const,
      label: 'Multicaixa Express',
      description: 'Pagamento móvel instantâneo por referência ou telemóvel autorizado.',
    },
    {
      id: 'dinheiro_fisico' as const,
      label: 'Dinheiro Físico',
      description: 'Pagamento presencial no ato da entrega em Caála e Huambo.',
    },
  ],
} as const;

export interface DeliveryZoneOption {
  id: string;
  label: string;
  feeAoa: number;
  note: string;
}

export const DELIVERY_ZONES: DeliveryZoneOption[] = [
  {
    id: 'levantamento_caala',
    label: 'Levantamento na Caála',
    feeAoa: 0,
    note: 'Combinação de ponto de encontro pelo WhatsApp',
  },
  {
    id: 'entrega_caala',
    label: 'Entrega Local (Caála)',
    feeAoa: 500,
    note: 'Entrega em mão no município da Caála',
  },
  {
    id: 'entrega_huambo',
    label: 'Cidade do Huambo',
    feeAoa: 1500,
    note: 'Entrega combinada na sede provincial do Huambo',
  },
  {
    id: 'combinar_whatsapp',
    label: 'Outra localização (A combinar)',
    feeAoa: 0,
    note: 'Valor de envio confirmado diretamente pelo WhatsApp',
  },
];

export const ANGOLA_PROVINCES: string[] = [
  'Huambo',
  'Luanda',
  'Benguela',
  'Bié',
  'Huíla',
  'Bengo',
  'Cabinda',
  'Cuando Cubango',
  'Cuanza Norte',
  'Cuanza Sul',
  'Cunene',
  'Lunda Norte',
  'Lunda Sul',
  'Malanje',
  'Moxico',
  'Namibe',
  'Uíge',
  'Zaire',
];

export const DESIGN_TOKENS = {
  colors: [
    { token: 'goldPrimary', hex: '#C49343', name: 'Dourado Principal', role: 'Acentos, botões de ação e detalhes metálicos' },
    { token: 'goldLuminous', hex: '#E5BD70', name: 'Dourado Luminoso', role: 'Brilhos, realces e acabamento joalheiro' },
    { token: 'obsidian', hex: '#11100F', name: 'Preto Editorial', role: 'Tipografia de alto contraste e superfícies de destaque' },
    { token: 'champagne', hex: '#EBD5C1', name: 'Champagne', role: 'Cartões estruturais, faixas e embalagens' },
    { token: 'cream', hex: '#FAF5EF', name: 'Creme Seda', role: 'Fundo principal da boutique' },
    { token: 'brown', hex: '#50382D', name: 'Castanho Cacau', role: 'Texto secundário e notas editoriais' },
    { token: 'white', hex: '#FFFFFF', name: 'Branco Puro', role: 'Superfícies de leitura e contraste' },
  ],
  typography: {
    display: 'Playfair Display',
    editorial: 'Cormorant Garamond',
    ui: 'Inter',
  },
} as const;

export const VISUAL_ASSETS = {
  referenceLogo: '/assets/aistudio/IMG-20261209-WA0000_60305e8f.jpg',
  referenceUi: '/assets/aistudio/file_0000000011cc82108b60269174d31560_6bcd59c1.png',
  brandEmblem: '/src/assets/images/brand_identity_emblem_1796783097984.jpg',
  heroDesktop: '/src/assets/images/hero_desktop_campaign_1796783098366.jpg',
  heroMobile: '/src/assets/images/hero_mobile_campaign_1796783098251.jpg',
  earringsPedestal: '/src/assets/images/editorial_earrings_pedestal_1796783098596.jpg',
  braceletsRings: '/src/assets/images/editorial_bracelets_rings_1796783098596.jpg',
  packagingChampagne: '/src/assets/images/luxury_packaging_champagne_1796783099431.jpg',
  catColares: '/src/assets/images/cat_colares_seda_1796789624454.jpg',
  catAneis: '/src/assets/images/cat_aneis_champagne_1796789626320.jpg',
  catArgolas: '/src/assets/images/cat_argolas_douradas_1796789625915.jpg',
  catConjuntos: '/src/assets/images/cat_conjuntos_luxo_1796789625492.jpg',
  catOutros: '/src/assets/images/cat_outros_acessorios_1796789626801.jpg',
  bannerPromocoes: '/src/assets/images/banner_promocoes_boutique_1796789626726.jpg',
  adminBanner: '/src/assets/images/admin_banner_boutique_1796790720158.jpg',
  adminEmptyBox: '/src/assets/images/admin_empty_state_box_1796790720313.jpg',
  adminOwnerPortrait: '/src/assets/images/admin_owner_portrait_1796790720950.jpg',
  adminStockOrganizer: '/src/assets/images/admin_stock_organizer_1796790721240.jpg',
  sceneChampagneStudio: '/src/assets/images/scene_champagne_studio_1796810694842.jpg',
  sceneGoldenSilk: '/src/assets/images/scene_golden_silk_1796810696036.jpg',
  sceneMinimalPearl: '/src/assets/images/scene_minimal_pearl_1796810695926.jpg',
  sceneRoyalBlack: '/src/assets/images/scene_royal_black_1796810696198.jpg',
  sceneEditorialJewelry: '/src/assets/images/scene_editorial_jewelry_1796810697033.jpg',
  sceneLuxuryPedestal: '/src/assets/images/scene_luxury_pedestal_1796810697343.jpg',
  heroSlideIdentityDesktop: '/src/assets/images/hero_slide_identity_desktop_1796829408361.jpg',
  heroSlideIdentityMobile: '/src/assets/images/hero_slide_identity_mobile_1796829409568.jpg',
  heroSlideEarringsDesktop: '/src/assets/images/hero_slide_earrings_desktop_1796829409053.jpg',
  heroSlideSpecialDesktop: '/src/assets/images/hero_slide_special_desktop_1796829409924.jpg',
  heroSlideSpecialMobile: '/src/assets/images/hero_slide_special_mobile_1796829411662.jpg',
  heroSlideGiftsDesktop: '/src/assets/images/hero_slide_gifts_desktop_1796829410720.jpg',
  realEarring01Front: '/src/assets/images/real-catalog/earring_01_discos_front.jpg',
  realEarring01Alt: '/src/assets/images/real-catalog/earring_01_discos_alt.jpg',
  realEarring01Macro: '/src/assets/images/real-catalog/earring_01_discos_macro.jpg',
  realEarring02Studio: '/src/assets/images/real-catalog/earring_02_gaiola_perola.jpg',
  realEarring02Macro: '/src/assets/images/real-catalog/earring_02_gaiola_macro.jpg',
  realEarring03Studio: '/src/assets/images/real-catalog/earring_03_esmeralda_arame.jpg',
  realEarring03Macro: '/src/assets/images/real-catalog/earring_03_esmeralda_macro.jpg',
  realEarring04Studio: '/src/assets/images/real-catalog/earring_04_gotas_espelhadas.jpg',
  realEarring04Macro: '/src/assets/images/real-catalog/earring_04_gotas_macro.jpg',
  realEarring05Studio: '/src/assets/images/real-catalog/earring_05_argolas_ovais.jpg',
  realEarring05Macro: '/src/assets/images/real-catalog/earring_05_argolas_macro.jpg',
  realEarring06Studio: '/src/assets/images/real-catalog/earring_06_meias_argolas.jpg',
  realEarring06Macro: '/src/assets/images/real-catalog/earring_06_meias_macro.jpg',
  realEarring07Studio: '/src/assets/images/real-catalog/earring_07_organico_perola.jpg',
  realEarring07Macro: '/src/assets/images/real-catalog/earring_07_organico_macro.jpg',
} as const;

export const DEFAULT_HERO_SLIDES: HeroSlideConfig[] = [
  {
    id: 'slide-identidade',
    order: 1,
    active: true,
    status: 'approved',
    publishedToStore: true,
    eyebrow: 'Caála · Huambo · Angola',
    title: 'VASS-ACESSÓRIOS',
    subtitle: 'Elegância em cada detalhe.',
    description: 'Bijuterias e acessórios femininos para realçar a tua beleza.',
    ctaLabel: 'Descobrir coleção',
    ctaTargetType: 'route',
    ctaTargetValue: 'produtos',
    secondaryCtaLabel: 'Falar no WhatsApp',
    desktopImageUrl: VISUAL_ASSETS.heroSlideIdentityDesktop,
    mobileImageUrl: VISUAL_ASSETS.heroSlideIdentityMobile,
    imageAlt: 'Mulher elegante com brincos e colares dourados VASS-ACESSÓRIOS',
    focalPointDesktop: '80% 35%',
    focalPointMobile: '50% 18%',
    zoomStyle: 'ken_burns_in',
    scrimTone: 'warm_cream',
  },
  {
    id: 'slide-brincos',
    order: 2,
    active: true,
    status: 'approved',
    publishedToStore: true,
    eyebrow: 'Coleção de Brincos',
    title: 'Pequenos detalhes. Grande elegância.',
    description: 'Descobre brincos que dão personalidade e brilho ao teu estilo.',
    ctaLabel: 'Explorar brincos',
    ctaTargetType: 'category',
    ctaTargetValue: 'brincos',
    desktopImageUrl: VISUAL_ASSETS.heroSlideEarringsDesktop,
    mobileImageUrl: VISUAL_ASSETS.heroSlideEarringsDesktop,
    imageAlt: 'Composição fotográfica macro de brincos dourados com pérolas e pedras',
    focalPointDesktop: '75% 48%',
    focalPointMobile: '68% 36%',
    zoomStyle: 'drift_left',
    scrimTone: 'warm_cream',
  },
  {
    id: 'slide-especial',
    order: 3,
    active: true,
    status: 'approved',
    publishedToStore: true,
    eyebrow: 'Coleção Especial',
    title: 'O teu estilo merece brilhar.',
    description: 'Encontra acessórios que combinam contigo e com cada ocasião.',
    ctaLabel: 'Ver coleção',
    ctaTargetType: 'route',
    ctaTargetValue: 'produtos',
    desktopImageUrl: VISUAL_ASSETS.heroSlideSpecialDesktop,
    mobileImageUrl: VISUAL_ASSETS.heroSlideSpecialMobile,
    imageAlt: 'Campanha especial VASS-ACESSÓRIOS com iluminação champagne cinematográfica',
    focalPointDesktop: '78% 28%',
    focalPointMobile: '50% 16%',
    zoomStyle: 'ken_burns_out',
    scrimTone: 'champagne_editorial',
  },
  {
    id: 'slide-presentes',
    order: 4,
    active: true,
    status: 'approved',
    publishedToStore: true,
    eyebrow: 'Presentes Especiais',
    title: 'Oferece beleza. Oferece elegância.',
    description: 'Surpreende alguém especial com detalhes escolhidos com carinho.',
    ctaLabel: 'Descobrir acessórios',
    ctaTargetType: 'route',
    ctaTargetValue: 'produtos',
    desktopImageUrl: VISUAL_ASSETS.heroSlideGiftsDesktop,
    mobileImageUrl: VISUAL_ASSETS.heroSlideGiftsDesktop,
    imageAlt: 'Caixa de presente champagne com fita dourada e bijuterias VASS-ACESSÓRIOS',
    focalPointDesktop: '78% 45%',
    focalPointMobile: '72% 40%',
    zoomStyle: 'drift_right',
    scrimTone: 'warm_cream',
  },
];

export const STUDIO_SCENES: import('../types').StudioSceneOption[] = [
  {
    id: 'champagne_studio',
    name: 'Champagne Studio',
    subtitle: 'Travertino quente, seda champagne e luz natural de janela',
    imageUrl: VISUAL_ASSETS.sceneChampagneStudio,
    backdropPalette: ['#FAF5EF', '#EBD5C1', '#C49343'],
    promptHint:
      'Travertino creme aquecido com drapeado suave de seda champagne (#EBD5C1) ao fundo e sombras suaves de luz natural de estúdio.',
  },
  {
    id: 'golden_silk',
    name: 'Golden Silk',
    subtitle: 'Ondas fluidas de cetim marfim com reflexo dourado luminoso',
    imageUrl: VISUAL_ASSETS.sceneGoldenSilk,
    backdropPalette: ['#FAF5EF', '#F3DEC0', '#E5BD70'],
    promptHint:
      'Tecido de seda acetinada marfim e champagne em ondas fluidas com iluminação lateral dourada suave e foco central limpo.',
  },
  {
    id: 'minimal_pearl',
    name: 'Minimal Pearl',
    subtitle: 'Mármore branco-creme com bandeja de porcelana nacarada',
    imageUrl: VISUAL_ASSETS.sceneMinimalPearl,
    backdropPalette: ['#FFFFFF', '#FAF5EF', '#EBD5C1'],
    promptHint:
      'Superfície minimalista em mármore creme suave e porcelana nacarada com luz difusa da manhã e sombras discretas.',
  },
  {
    id: 'royal_black',
    name: 'Royal Black',
    subtitle: 'Veludo preto obsidiana e ardósia escura com contorno dourado',
    imageUrl: VISUAL_ASSETS.sceneRoyalBlack,
    backdropPalette: ['#11100F', '#23201E', '#C49343'],
    promptHint:
      'Fundo escuro luxuoso em veludo preto mate e pedra ardósia escura com brilho dourado subtil no recorte e contraste editorial.',
  },
  {
    id: 'soft_beige',
    name: 'Soft Beige',
    subtitle: 'Gradiente areia cálida e textura de linho neutro minimalista',
    isProceduralCanvas: true,
    backdropPalette: ['#FAF5EF', '#EFE1D1', '#DFC5AC'],
    promptHint:
      'Superfície bege suave e acolhedora em linho creme e gesso mate com luz natural difusa e estética limpa de boutique.',
  },
  {
    id: 'editorial_jewelry',
    name: 'Editorial Jewelry',
    subtitle: 'Mesa editorial de calcário natural com sombra geométrica suave',
    imageUrl: VISUAL_ASSETS.sceneEditorialJewelry,
    backdropPalette: ['#FAF5EF', '#EBD5C1', '#50382D'],
    promptHint:
      'Cenário de revista internacional de joalharia com pedra calcária clara, linho orgânico e feixe de luz solar suave.',
  },
  {
    id: 'luxury_pedestal',
    name: 'Luxury Pedestal',
    subtitle: 'Pódio geométrico em travertino com filete de latão escovado',
    imageUrl: VISUAL_ASSETS.sceneLuxuryPedestal,
    backdropPalette: ['#FAF5EF', '#E4CCB4', '#C49343'],
    promptHint:
      'Pedestal arquitetónico baixo em travertino creme com detalhe fino em latão dourado e iluminação de galeria de luxo.',
  },
  {
    id: 'bridal_collection',
    name: 'Bridal Collection',
    subtitle: 'Organza marfim translúcida e halo luminoso de cerimónia',
    isProceduralCanvas: true,
    backdropPalette: ['#FFFFFF', '#FAF5EF', '#F0DFCB'],
    promptHint:
      'Cenário romântico e sofisticado em organza marfim luminosa com brilho perolado suave para ocasiões especiais e noivas.',
  },
];

export const STUDIO_EXPORT_FORMATS: Array<{
  id: import('../types').CampaignFormat;
  label: string;
  channel: string;
  ratioLabel: string;
  width: number;
  height: number;
}> = [
  { id: 'store_1_1', label: 'Loja Online (1:1)', channel: 'Loja VASS', ratioLabel: '1:1', width: 1080, height: 1080 },
  { id: 'catalog_4_5', label: 'Catálogo Boutique (4:5)', channel: 'Catálogo', ratioLabel: '4:5', width: 1080, height: 1350 },
  { id: 'whatsapp_9_16', label: 'WhatsApp Status (9:16)', channel: 'WhatsApp', ratioLabel: '9:16', width: 1080, height: 1920 },
  { id: 'instagram_1_1', label: 'Instagram Feed Quadrado (1:1)', channel: 'Instagram', ratioLabel: '1:1', width: 1080, height: 1080 },
  { id: 'instagram_4_5', label: 'Instagram Feed Retrato (4:5)', channel: 'Instagram', ratioLabel: '4:5', width: 1080, height: 1350 },
  { id: 'facebook_1_1', label: 'Facebook Quadrado (1:1)', channel: 'Facebook', ratioLabel: '1:1', width: 1080, height: 1080 },
  { id: 'facebook_191_1', label: 'Facebook Destaque (1.91:1)', channel: 'Facebook', ratioLabel: '1.91:1', width: 1200, height: 628 },
];

export const ORDER_STATUS_FLOW = [
  { id: 'nova', label: 'Nova', tone: 'gold' },
  { id: 'aguardando_confirmacao', label: 'Aguardando confirmação', tone: 'amber' },
  { id: 'aguardando_pagamento', label: 'Aguardando pagamento', tone: 'amber' },
  { id: 'pagamento_confirmado', label: 'Pagamento confirmado', tone: 'green' },
  { id: 'em_preparacao', label: 'Em preparação', tone: 'dark' },
  { id: 'em_entrega', label: 'Em entrega', tone: 'dark' },
  { id: 'concluida', label: 'Concluída', tone: 'green' },
  { id: 'cancelada', label: 'Cancelada', tone: 'red' },
] as const;

export interface EditorialCampaignAsset {
  id: string;
  kind: 'banner' | 'categoria' | 'editorial' | 'embalagem' | 'identidade';
  title: string;
  subtitle: string;
  imageUrl: string;
  aspect: '16:9' | '9:16' | '4:3' | '1:1';
  isEditorialOnly: true;
}

/**
 * Biblioteca de imagens editoriais e de campanha geradas via Nano Banana.
 * Marcadas explicitamente com isEditorialOnly = true para nunca simularem stock real.
 */
export const EDITORIAL_CAMPAIGN_ASSETS: EditorialCampaignAsset[] = [
  {
    id: 'camp-hero-desktop',
    kind: 'banner',
    title: 'Banner Principal Desktop (16:9)',
    subtitle: 'Direção artística editorial — Seda champagne & brilho dourado',
    imageUrl: VISUAL_ASSETS.heroDesktop,
    aspect: '16:9',
    isEditorialOnly: true,
  },
  {
    id: 'camp-hero-mobile',
    kind: 'banner',
    title: 'Banner Vertical Mobile (9:16)',
    subtitle: 'Retrato vertical adaptado à experiência móvel angolana',
    imageUrl: VISUAL_ASSETS.heroMobile,
    aspect: '9:16',
    isEditorialOnly: true,
  },
  {
    id: 'camp-promo-banner',
    kind: 'banner',
    title: 'Banner Promocional & Ofertas (16:9)',
    subtitle: 'Caixa champagne entreaberta sobre seda creme com brilho dourado',
    imageUrl: VISUAL_ASSETS.bannerPromocoes,
    aspect: '16:9',
    isEditorialOnly: true,
  },
  {
    id: 'camp-cat-brincos',
    kind: 'categoria',
    title: 'Editorial Brincos em Pedestal',
    subtitle: 'Fotografia macro sobre travertino creme e seda champagne',
    imageUrl: VISUAL_ASSETS.earringsPedestal,
    aspect: '4:3',
    isEditorialOnly: true,
  },
  {
    id: 'camp-cat-colares',
    kind: 'categoria',
    title: 'Editorial Colares em Seda',
    subtitle: 'Correntes delicadas e pendente de cristal sobre seda champagne',
    imageUrl: VISUAL_ASSETS.catColares,
    aspect: '4:3',
    isEditorialOnly: true,
  },
  {
    id: 'camp-cat-pulseiras',
    kind: 'categoria',
    title: 'Editorial Pulseira Cinco Esferas',
    subtitle: 'Aro aberto icónico de cinco esferas sobre pedra creme',
    imageUrl: VISUAL_ASSETS.braceletsRings,
    aspect: '4:3',
    isEditorialOnly: true,
  },
  {
    id: 'camp-cat-aneis',
    kind: 'categoria',
    title: 'Editorial Anéis Esculturais',
    subtitle: 'Solitário e anéis dourados sobre travertino e cetim',
    imageUrl: VISUAL_ASSETS.catAneis,
    aspect: '4:3',
    isEditorialOnly: true,
  },
  {
    id: 'camp-cat-argolas',
    kind: 'categoria',
    title: 'Editorial Argolas Douradas',
    subtitle: 'Argolas tubulares espelhadas sobre seda creme e champagne',
    imageUrl: VISUAL_ASSETS.catArgolas,
    aspect: '4:3',
    isEditorialOnly: true,
  },
  {
    id: 'camp-cat-conjuntos',
    kind: 'categoria',
    title: 'Editorial Conjuntos Coordenados',
    subtitle: 'Parure completa de colar, brincos e pulseira em veludo creme',
    imageUrl: VISUAL_ASSETS.catConjuntos,
    aspect: '4:3',
    isEditorialOnly: true,
  },
  {
    id: 'camp-cat-outros',
    kind: 'categoria',
    title: 'Editorial Outros Acessórios',
    subtitle: 'Presilhas com pérolas e alfinetes dourados sobre linho creme',
    imageUrl: VISUAL_ASSETS.catOutros,
    aspect: '4:3',
    isEditorialOnly: true,
  },
  {
    id: 'camp-packaging',
    kind: 'embalagem',
    title: 'Embalagem & Experiência Boutique',
    subtitle: 'Caixa champagne, fita preta acetinada e esferas douradas',
    imageUrl: VISUAL_ASSETS.packagingChampagne,
    aspect: '4:3',
    isEditorialOnly: true,
  },
  {
    id: 'camp-emblem',
    kind: 'identidade',
    title: 'Símbolo Metálico de Referência (VA)',
    subtitle: 'Estudo de relevo metálico sobre preto obsidiana',
    imageUrl: VISUAL_ASSETS.brandEmblem,
    aspect: '1:1',
    isEditorialOnly: true,
  },
  {
    id: 'camp-admin-banner',
    kind: 'editorial',
    title: 'Banner Administrativo da Boutique',
    subtitle: 'Secretária de curadoria com bandeja champagne e veludo preto',
    imageUrl: VISUAL_ASSETS.adminBanner,
    aspect: '16:9',
    isEditorialOnly: true,
  },
  {
    id: 'camp-admin-empty',
    kind: 'embalagem',
    title: 'Estado Vazio Editorial',
    subtitle: 'Caixa champagne minimalista para estados sem registos',
    imageUrl: VISUAL_ASSETS.adminEmptyBox,
    aspect: '4:3',
    isEditorialOnly: true,
  },
  {
    id: 'camp-admin-owner',
    kind: 'identidade',
    title: 'Retrato Editorial da Proprietária',
    subtitle: 'Direção criativa executiva VASS-ACESSÓRIOS',
    imageUrl: VISUAL_ASSETS.adminOwnerPortrait,
    aspect: '1:1',
    isEditorialOnly: true,
  },
  {
    id: 'camp-admin-stock',
    kind: 'editorial',
    title: 'Organizador de Inventário & Stock',
    subtitle: 'Tabuleiro compartimentado de joalharia sobre linho creme',
    imageUrl: VISUAL_ASSETS.adminStockOrganizer,
    aspect: '4:3',
    isEditorialOnly: true,
  },
];

export const INITIAL_CATEGORIES: Category[] = [
  {
    id: 'brincos',
    name: 'Brincos',
    slug: 'brincos',
    description: 'Modelos geométricos, filigrana dourada e pontos de cristal.',
    imageUrl: VISUAL_ASSETS.earringsPedestal,
    displayOrder: 1,
    active: true,
  },
  {
    id: 'colares',
    name: 'Colares',
    slug: 'colares',
    description: 'Correntes delicadas, pendentes solitários e camadas finas.',
    imageUrl: VISUAL_ASSETS.catColares,
    displayOrder: 2,
    active: true,
  },
  {
    id: 'pulseiras',
    name: 'Pulseiras',
    slug: 'pulseiras',
    description: 'Pulseiras abertas icónicas de cinco esferas e malhas douradas.',
    imageUrl: VISUAL_ASSETS.braceletsRings,
    displayOrder: 3,
    active: true,
  },
  {
    id: 'aneis',
    name: 'Anéis',
    slug: 'aneis',
    description: 'Anéis esculturais e solitários com acabamento polido.',
    imageUrl: VISUAL_ASSETS.catAneis,
    displayOrder: 4,
    active: true,
  },
  {
    id: 'argolas',
    name: 'Argolas',
    slug: 'argolas',
    description: 'Argolas clássicas e tubulares em banho dourado duradouro.',
    imageUrl: VISUAL_ASSETS.catArgolas,
    displayOrder: 5,
    active: true,
  },
  {
    id: 'conjuntos',
    name: 'Conjuntos',
    slug: 'conjuntos',
    description: 'Combinações harmoniosas prontas para ocasiões especiais.',
    imageUrl: VISUAL_ASSETS.catConjuntos,
    displayOrder: 6,
    active: true,
  },
  {
    id: 'outros-acessorios',
    name: 'Outros acessórios',
    slug: 'outros-acessorios',
    description: 'Presilhas de cabelo, alfinetes e detalhes femininos selecionados.',
    imageUrl: VISUAL_ASSETS.catOutros,
    displayOrder: 7,
    active: true,
  },
  {
    id: 'promocoes',
    name: 'Promoções',
    slug: 'promocoes',
    description: 'Seleção especial com preços promocionais por tempo limitado.',
    imageUrl: VISUAL_ASSETS.bannerPromocoes,
    displayOrder: 8,
    active: true,
  },
];

/**
 * Fonte única de verdade para a inicialização explícita da administração no Firestore.
 * Derivada diretamente dos modelos reais fotografados (MOD-01 a MOD-07), sem preços nem
 * stock inventados, e guardada como oculta até confirmação da proprietária.
 */
export const ADMIN_TEMPLATE_PRODUCTS: Product[] = buildRealCatalogSeedProducts();
