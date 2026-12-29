import type { CatalogCompositionStyle, VisualPipelineStage } from '../types';

export interface RealEarringPhotoRecord {
  id: string;
  modelCode: string;
  originalFilename: string;
  originalUrl: string;
  editedStudioUrl: string;
  macroDetailUrl: string;
  dimensionsLabel: string;
  originalSizeKb: number;
  optimizedWebpSizeKb: number;
  viewRole: 'primary' | 'secondary_angle' | 'duplicate_angle';
  duplicateOfPhotoId?: string;
  duplicateReason?: string;
  qualityLevel: 'boa' | 'media_requer_enquadramento' | 'reflexo_exterior';
  treatmentApplied: string[];
  observedTraits: string[];
  provisionalVisualLabel: string;
  visualDescription: string;
  commercialConfirmationStatus: 'pendente para confirmação da proprietária';
  defaultPipelineStage: VisualPipelineStage;
}

export interface RealEarringModel {
  modelCode: string;
  suggestedProductId: string;
  provisionalVisualTitle: string;
  visualSummary: string;
  categoryId: 'brincos' | 'argolas';
  categoryName: 'Brincos' | 'Argolas';
  observedDetails: string[];
  primaryPhotoId: string;
  secondaryPhotoIds: string[];
  studioImageUrl: string;
  alternateStudioImageUrl?: string;
  macroDetailImageUrl: string;
  supportedCompositions: CatalogCompositionStyle[];
  commercialStatusLabel: 'Pendente para confirmação da proprietária';
  pendingFields: Array<'Nome oficial' | 'Preço em Kz' | 'Material exato' | 'Quantidade em stock'>;
}

export const CATALOG_COMPOSITION_STYLES: Array<{
  id: CatalogCompositionStyle;
  code: 'A' | 'B' | 'C' | 'D' | 'E';
  label: string;
  subtitle: string;
  backdropPalette: [string, string, string];
  sceneAssetKey?: string;
}> = [
  {
    id: 'editorial_champagne',
    code: 'A',
    label: 'Editorial Champagne',
    subtitle: 'Moldura quente #EBD5C1 com luz natural e sombra suave de galeria.',
    backdropPalette: ['#FAF5EF', '#EBD5C1', '#D9BE9E'],
    sceneAssetKey: '/src/assets/images/scene_champagne_studio_1796810694842.jpg',
  },
  {
    id: 'minimalismo_creme',
    code: 'B',
    label: 'Minimalismo Creme',
    subtitle: 'Fundo creme seda #FAF5EF limpo com foco absoluto na peça real.',
    backdropPalette: ['#FFFFFF', '#FAF5EF', '#F1E7DC'],
  },
  {
    id: 'exposicao_marmore',
    code: 'C',
    label: 'Exposição sobre Mármore',
    subtitle: 'Composição luminosa sobre pedra travertino e mármore nacarado.',
    backdropPalette: ['#FFFFFF', '#F7F1E9', '#E6D6C4'],
    sceneAssetKey: '/src/assets/images/scene_minimal_pearl_1796810695926.jpg',
  },
  {
    id: 'seda_dourada',
    code: 'D',
    label: 'Seda Dourada',
    subtitle: 'Ondas acetinadas douradas com filete #C49343 e destaque editorial.',
    backdropPalette: ['#FAF5EF', '#F3DEC0', '#E5BD70'],
    sceneAssetKey: '/src/assets/images/scene_golden_silk_1796810696036.jpg',
  },
  {
    id: 'macro_detalhes',
    code: 'E',
    label: 'Macro de Detalhes',
    subtitle: 'Enquadramento aproximado dos acabamentos reais sem distorcer a peça.',
    backdropPalette: ['#FAF5EF', '#EFE2D3', '#E3CCB4'],
  },
];

/**
 * Inventário oficial das 8 fotografias reais anexadas à VASS-ACESSÓRIOS.
 * Os ficheiros originais em /assets/aistudio/* permanecem intocados.
 * Nenhum preço em Kz, stock ou material comercial não confirmado é inventado aqui.
 */
export const REAL_EARRING_PHOTOS: RealEarringPhotoRecord[] = [
  {
    id: 'real-photo-wa0009-1',
    modelCode: 'MOD-01',
    originalFilename: 'IMG-20261209-WA0009(1).jpg',
    originalUrl: '/assets/aistudio/IMG-20261209-WA0009_1__e44a17ae.jpg',
    editedStudioUrl: '/src/assets/images/real-catalog/earring_01_discos_front.jpg',
    macroDetailUrl: '/src/assets/images/real-catalog/earring_01_discos_macro.jpg',
    dimensionsLabel: '960 × 1280 px',
    originalSizeKb: 179,
    optimizedWebpSizeKb: 37,
    viewRole: 'primary',
    qualityLevel: 'reflexo_exterior',
    treatmentApplied: [
      'Recorte limpo centrado no par de discos dourados sem dedos nem fundo exterior',
      'Equilíbrio tonal quente e melhoria suave de nitidez sem alterar a superfície metálica',
      'Conversão otimizada para WebP (37 KB) com fallback JPG progressivo',
    ],
    observedTraits: [
      'Par de brincos dourados articulados compostos por disco pequeno superior e disco maior inferior',
      'Acabamento metálico liso espelhado apresentado em cartão branco "FASHION"',
    ],
    provisionalVisualLabel: 'Brincos Discos Duplos Dourados (Vista Frontal)',
    visualDescription:
      'Fotografia frontal direta do par de brincos dourados de discos duplos articulados.',
    commercialConfirmationStatus: 'pendente para confirmação da proprietária',
    defaultPipelineStage: 'edited',
  },
  {
    id: 'real-photo-wa0001',
    modelCode: 'MOD-01',
    originalFilename: 'IMG-20261209-WA0001.jpg',
    originalUrl: '/assets/aistudio/IMG-20261209-WA0001_9740cb4a.jpg',
    editedStudioUrl: '/src/assets/images/real-catalog/earring_01_discos_alt.jpg',
    macroDetailUrl: '/src/assets/images/real-catalog/earring_01_discos_macro.jpg',
    dimensionsLabel: '960 × 1280 px',
    originalSizeKb: 212,
    optimizedWebpSizeKb: 59,
    viewRole: 'duplicate_angle',
    duplicateOfPhotoId: 'real-photo-wa0009-1',
    duplicateReason:
      'Mesmo modelo de discos duplos dourados da foto WA0009(1), fotografado em ângulo inclinado com reflexo luminoso diferente.',
    qualityLevel: 'reflexo_exterior',
    treatmentApplied: [
      'Associada como vista secundária/duplicada do modelo MOD-01 para evitar produto duplicado na loja',
      'Recorte editorial champagne limpo mantendo os dois discos intactos',
      'Conversão WebP otimizada (59 KB)',
    ],
    observedTraits: [
      'Mesmo par de discos duplos dourados da foto WA0009(1) em inclinação oblíqua',
      'Brilho dourado horizontal captado sob luz natural',
    ],
    provisionalVisualLabel: 'Brincos Discos Duplos Dourados (Ângulo Inclinado)',
    visualDescription:
      'Segundo ângulo real do modelo MOD-01 útil como fotografia secundária na galeria.',
    commercialConfirmationStatus: 'pendente para confirmação da proprietária',
    defaultPipelineStage: 'edited',
  },
  {
    id: 'real-photo-wa0016',
    modelCode: 'MOD-02',
    originalFilename: 'IMG-20261209-WA0016.jpg',
    originalUrl: '/assets/aistudio/IMG-20261209-WA0016_a2da7678.jpg',
    editedStudioUrl: '/src/assets/images/real-catalog/earring_02_gaiola_perola.jpg',
    macroDetailUrl: '/src/assets/images/real-catalog/earring_02_gaiola_macro.jpg',
    dimensionsLabel: '960 × 1280 px',
    originalSizeKb: 203,
    optimizedWebpSizeKb: 52,
    viewRole: 'primary',
    qualityLevel: 'boa',
    treatmentApplied: [
      'Remoção do fundo exterior através de recorte estrito no cartão branco limpo',
      'Preservação rigorosa dos fios dourados entrelaçados e da conta nacarada interior',
      'Extração de vista macro dedicada para detalhes de trama metálica',
    ],
    observedTraits: [
      'Topo esférico dourado polido com pendente em gaiola esférica de fio dourado entrelaçado',
      'Conta branca perolada visível no interior da estrutura em fio',
    ],
    provisionalVisualLabel: 'Brincos Esfera Dourada com Gaiola e Conta Nacarada',
    visualDescription:
      'Fotografia nítida com detalhe elevado da trama em fio dourado e esfera interior.',
    commercialConfirmationStatus: 'pendente para confirmação da proprietária',
    defaultPipelineStage: 'edited',
  },
  {
    id: 'real-photo-wa0013',
    modelCode: 'MOD-03',
    originalFilename: 'IMG-20261209-WA0013.jpg',
    originalUrl: '/assets/aistudio/IMG-20261209-WA0013_b5f87d7a.jpg',
    editedStudioUrl: '/src/assets/images/real-catalog/earring_03_esmeralda_arame.jpg',
    macroDetailUrl: '/src/assets/images/real-catalog/earring_03_esmeralda_macro.jpg',
    dimensionsLabel: '960 × 1280 px',
    originalSizeKb: 212,
    optimizedWebpSizeKb: 67,
    viewRole: 'primary',
    qualityLevel: 'boa',
    treatmentApplied: [
      'Enquadramento centrado nas duas peças circulares sem alterar o disco verde-esmeralda nem os fios',
      'Ajuste equilibrado de contraste preservando a translucidez e a textura trançada do aro',
      'Macro detalhado do entrelaçado radial dourado',
    ],
    observedTraits: [
      'Disco liso dourado no topo combinado com aro grande trançado em relevo',
      'Fios dourados radiais cruzados sobre disco translúcido em tom verde-esmeralda',
    ],
    provisionalVisualLabel: 'Brincos Aro Trançado com Fios Dourados e Centro Verde-Esmeralda',
    visualDescription:
      'Modelo statement de alto contraste visual entre dourado e centro verde-esmeralda.',
    commercialConfirmationStatus: 'pendente para confirmação da proprietária',
    defaultPipelineStage: 'edited',
  },
  {
    id: 'real-photo-wa0005',
    modelCode: 'MOD-04',
    originalFilename: 'IMG-20261209-WA0005.jpg',
    originalUrl: '/assets/aistudio/IMG-20261209-WA0005_2d137bc8.jpg',
    editedStudioUrl: '/src/assets/images/real-catalog/earring_04_gotas_espelhadas.jpg',
    macroDetailUrl: '/src/assets/images/real-catalog/earring_04_gotas_macro.jpg',
    dimensionsLabel: '960 × 1280 px',
    originalSizeKb: 191,
    optimizedWebpSizeKb: 34,
    viewRole: 'primary',
    qualityLevel: 'reflexo_exterior',
    treatmentApplied: [
      'Recorte fechado nas gotas douradas para reduzir distrações periféricas do exterior',
      'Equilíbrio de temperatura de cor mantendo o brilho espelhado autêntico',
      'Conversão leve WebP (34 KB)',
    ],
    observedTraits: [
      'Par de brincos em formato gota volumosa com acabamento dourado espelhado liso',
      'Silhueta arredondada compacta sem pendentes adicionais',
    ],
    provisionalVisualLabel: 'Brincos Gota Volumosa Dourada Espelhada',
    visualDescription:
      'Brincos esculturais em formato de gota polida com brilho intenso.',
    commercialConfirmationStatus: 'pendente para confirmação da proprietária',
    defaultPipelineStage: 'edited',
  },
  {
    id: 'real-photo-wa0011',
    modelCode: 'MOD-05',
    originalFilename: 'IMG-20261209-WA0011.jpg',
    originalUrl: '/assets/aistudio/IMG-20261209-WA0011_de602aaf.jpg',
    editedStudioUrl: '/src/assets/images/real-catalog/earring_05_argolas_ovais.jpg',
    macroDetailUrl: '/src/assets/images/real-catalog/earring_05_argolas_macro.jpg',
    dimensionsLabel: '960 × 1280 px',
    originalSizeKb: 102,
    optimizedWebpSizeKb: 44,
    viewRole: 'primary',
    qualityLevel: 'media_requer_enquadramento',
    treatmentApplied: [
      'Reforço suave de micro-contraste e nitidez mantendo o contorno tubular fiel',
      'Enquadramento champagne equilibrando toda a curvatura oval das duas argolas',
      'Vista macro para destaque da espessura e polimento do tubo dourado',
    ],
    observedTraits: [
      'Argolas ovais abertas em tubo espesso dourado de superfície lisa e brilhante',
      'Pino de encaixe visível no topo da argola esquerda',
    ],
    provisionalVisualLabel: 'Argolas Ovais Tubulares Douradas',
    visualDescription:
      'Argolas alongadas de perfil tubular arredondado em tom dourado polido.',
    commercialConfirmationStatus: 'pendente para confirmação da proprietária',
    defaultPipelineStage: 'edited',
  },
  {
    id: 'real-photo-wa0003',
    modelCode: 'MOD-06',
    originalFilename: 'IMG-20261209-WA0003.jpg',
    originalUrl: '/assets/aistudio/IMG-20261209-WA0003_6441ec09.jpg',
    editedStudioUrl: '/src/assets/images/real-catalog/earring_06_meias_argolas.jpg',
    macroDetailUrl: '/src/assets/images/real-catalog/earring_06_meias_macro.jpg',
    dimensionsLabel: '960 × 1280 px',
    originalSizeKb: 136,
    optimizedWebpSizeKb: 45,
    viewRole: 'primary',
    qualityLevel: 'boa',
    treatmentApplied: [
      'Enquadramento centrado nas meias argolas caneladas com moldura editorial',
      'Suavização tonal leve mantendo intactas as duas nervuras paralelas polidas',
      'Macro detalhado do sulco central dourado',
    ],
    observedTraits: [
      'Meias argolas curtas e espessas com desenho duplo canelado (duas faixas paralelas)',
      'Acabamento metálico dourado brilhante',
    ],
    provisionalVisualLabel: 'Meias Argolas Duplas Caneladas Douradas',
    visualDescription:
      'Modelo compacto de contorno duplo paralelo e brilho dourado polido.',
    commercialConfirmationStatus: 'pendente para confirmação da proprietária',
    defaultPipelineStage: 'edited',
  },
  {
    id: 'real-photo-wa0007',
    modelCode: 'MOD-07',
    originalFilename: 'IMG-20261209-WA0007.jpg',
    originalUrl: '/assets/aistudio/IMG-20261209-WA0007_c3ba6cfc.jpg',
    editedStudioUrl: '/src/assets/images/real-catalog/earring_07_organico_perola.jpg',
    macroDetailUrl: '/src/assets/images/real-catalog/earring_07_organico_macro.jpg',
    dimensionsLabel: '960 × 1280 px',
    originalSizeKb: 121,
    optimizedWebpSizeKb: 18,
    viewRole: 'primary',
    qualityLevel: 'media_requer_enquadramento',
    treatmentApplied: [
      'Equilíbrio de brancos creme-champagne e nitidez suave na borda dourada fina',
      'Preservação integral do contraste entre a placa oval branca e a esfera branca inferior',
      'Compressão WebP ultraleve (18 KB)',
    ],
    observedTraits: [
      'Peça superior branca brilhante de contorno orgânico com filete fino dourado à volta',
      'Esfera branca lisa suspensa na base inferior',
    ],
    provisionalVisualLabel: 'Brincos Ovais Creme com Aro Dourado e Esfera Branca',
    visualDescription:
      'Composição luminosa em branco brilhante com acabamento fino dourado no contorno.',
    commercialConfirmationStatus: 'pendente para confirmação da proprietária',
    defaultPipelineStage: 'edited',
  },
];

export const REAL_EARRING_MODELS: RealEarringModel[] = [
  {
    modelCode: 'MOD-01',
    suggestedProductId: 'brincos-reais-discos-duplos',
    provisionalVisualTitle: 'Brincos Discos Duplos Dourados',
    visualSummary:
      'Par de discos duplos articulados em tom dourado polido (inclui 2 ângulos reais: WA0009(1) e WA0001 + vista macro).',
    categoryId: 'brincos',
    categoryName: 'Brincos',
    observedDetails: [
      'Dois discos circulares articulados em acabamento dourado liso',
      'Fotografia duplicada WA0001 associada como ângulo secundário real',
    ],
    primaryPhotoId: 'real-photo-wa0009-1',
    secondaryPhotoIds: ['real-photo-wa0001'],
    studioImageUrl: '/src/assets/images/real-catalog/earring_01_discos_front.jpg',
    alternateStudioImageUrl: '/src/assets/images/real-catalog/earring_01_discos_alt.jpg',
    macroDetailImageUrl: '/src/assets/images/real-catalog/earring_01_discos_macro.jpg',
    supportedCompositions: [
      'editorial_champagne',
      'minimalismo_creme',
      'exposicao_marmore',
      'seda_dourada',
      'macro_detalhes',
    ],
    commercialStatusLabel: 'Pendente para confirmação da proprietária',
    pendingFields: ['Nome oficial', 'Preço em Kz', 'Material exato', 'Quantidade em stock'],
  },
  {
    modelCode: 'MOD-02',
    suggestedProductId: 'brincos-reais-gaiola-perola',
    provisionalVisualTitle: 'Brincos Esfera & Gaiola Dourada',
    visualSummary:
      'Topo esférico dourado com pendente em gaiola de fio dourado entrelaçado e conta branca interior.',
    categoryId: 'brincos',
    categoryName: 'Brincos',
    observedDetails: [
      'Esfera dourada lisa superior com pendente vazado em fio dourado',
      'Conta branca nacarada visível no centro da gaiola',
    ],
    primaryPhotoId: 'real-photo-wa0016',
    secondaryPhotoIds: [],
    studioImageUrl: '/src/assets/images/real-catalog/earring_02_gaiola_perola.jpg',
    macroDetailImageUrl: '/src/assets/images/real-catalog/earring_02_gaiola_macro.jpg',
    supportedCompositions: [
      'editorial_champagne',
      'minimalismo_creme',
      'exposicao_marmore',
      'seda_dourada',
      'macro_detalhes',
    ],
    commercialStatusLabel: 'Pendente para confirmação da proprietária',
    pendingFields: ['Nome oficial', 'Preço em Kz', 'Material exato', 'Quantidade em stock'],
  },
  {
    modelCode: 'MOD-03',
    suggestedProductId: 'brincos-reais-esmeralda-arame',
    provisionalVisualTitle: 'Brincos Aro Trançado Esmeralda',
    visualSummary:
      'Topo circular dourado com aro trançado em relevo, fios radiais dourados e disco translúcido verde-esmeralda.',
    categoryId: 'brincos',
    categoryName: 'Brincos',
    observedDetails: [
      'Aro circular grande com textura trançada e trama radial de fios dourados',
      'Centro translúcido em tom verde-esmeralda',
    ],
    primaryPhotoId: 'real-photo-wa0013',
    secondaryPhotoIds: [],
    studioImageUrl: '/src/assets/images/real-catalog/earring_03_esmeralda_arame.jpg',
    macroDetailImageUrl: '/src/assets/images/real-catalog/earring_03_esmeralda_macro.jpg',
    supportedCompositions: [
      'editorial_champagne',
      'minimalismo_creme',
      'exposicao_marmore',
      'seda_dourada',
      'macro_detalhes',
    ],
    commercialStatusLabel: 'Pendente para confirmação da proprietária',
    pendingFields: ['Nome oficial', 'Preço em Kz', 'Material exato', 'Quantidade em stock'],
  },
  {
    modelCode: 'MOD-04',
    suggestedProductId: 'brincos-reais-gotas-douradas',
    provisionalVisualTitle: 'Brincos Gota Dourada Espelhada',
    visualSummary:
      'Brincos lisos em formato gota volumosa com acabamento dourado de alto brilho espelhado.',
    categoryId: 'brincos',
    categoryName: 'Brincos',
    observedDetails: [
      'Formato gota arredondada compacta com superfície dourada polida',
    ],
    primaryPhotoId: 'real-photo-wa0005',
    secondaryPhotoIds: [],
    studioImageUrl: '/src/assets/images/real-catalog/earring_04_gotas_espelhadas.jpg',
    macroDetailImageUrl: '/src/assets/images/real-catalog/earring_04_gotas_macro.jpg',
    supportedCompositions: [
      'editorial_champagne',
      'minimalismo_creme',
      'exposicao_marmore',
      'seda_dourada',
      'macro_detalhes',
    ],
    commercialStatusLabel: 'Pendente para confirmação da proprietária',
    pendingFields: ['Nome oficial', 'Preço em Kz', 'Material exato', 'Quantidade em stock'],
  },
  {
    modelCode: 'MOD-05',
    suggestedProductId: 'argolas-reais-ovais-douradas',
    provisionalVisualTitle: 'Argolas Ovais Tubulares Douradas',
    visualSummary:
      'Argolas ovais alongadas de tubo espesso em tom dourado brilhante.',
    categoryId: 'argolas',
    categoryName: 'Argolas',
    observedDetails: [
      'Perfil oval tubular espesso em tom dourado polido',
    ],
    primaryPhotoId: 'real-photo-wa0011',
    secondaryPhotoIds: [],
    studioImageUrl: '/src/assets/images/real-catalog/earring_05_argolas_ovais.jpg',
    macroDetailImageUrl: '/src/assets/images/real-catalog/earring_05_argolas_macro.jpg',
    supportedCompositions: [
      'editorial_champagne',
      'minimalismo_creme',
      'exposicao_marmore',
      'seda_dourada',
      'macro_detalhes',
    ],
    commercialStatusLabel: 'Pendente para confirmação da proprietária',
    pendingFields: ['Nome oficial', 'Preço em Kz', 'Material exato', 'Quantidade em stock'],
  },
  {
    modelCode: 'MOD-06',
    suggestedProductId: 'argolas-reais-meias-caneladas',
    provisionalVisualTitle: 'Meias Argolas Duplas Caneladas',
    visualSummary:
      'Meias argolas compactas de relevo duplo canelado em tom dourado polido.',
    categoryId: 'argolas',
    categoryName: 'Argolas',
    observedDetails: [
      'Desenho com duas faixas paralelas arredondadas em dourado brilhante',
    ],
    primaryPhotoId: 'real-photo-wa0003',
    secondaryPhotoIds: [],
    studioImageUrl: '/src/assets/images/real-catalog/earring_06_meias_argolas.jpg',
    macroDetailImageUrl: '/src/assets/images/real-catalog/earring_06_meias_macro.jpg',
    supportedCompositions: [
      'editorial_champagne',
      'minimalismo_creme',
      'exposicao_marmore',
      'seda_dourada',
      'macro_detalhes',
    ],
    commercialStatusLabel: 'Pendente para confirmação da proprietária',
    pendingFields: ['Nome oficial', 'Preço em Kz', 'Material exato', 'Quantidade em stock'],
  },
  {
    modelCode: 'MOD-07',
    suggestedProductId: 'brincos-reais-organico-branco',
    provisionalVisualTitle: 'Brincos Orgânicos Creme & Esfera',
    visualSummary:
      'Placa oval branca de contorno orgânico com filete fino dourado e esfera branca suspensa.',
    categoryId: 'brincos',
    categoryName: 'Brincos',
    observedDetails: [
      'Topo branco brilhante em forma orgânica emoldurado a dourado fino',
      'Esfera branca lisa na parte inferior',
    ],
    primaryPhotoId: 'real-photo-wa0007',
    secondaryPhotoIds: [],
    studioImageUrl: '/src/assets/images/real-catalog/earring_07_organico_perola.jpg',
    macroDetailImageUrl: '/src/assets/images/real-catalog/earring_07_organico_macro.jpg',
    supportedCompositions: [
      'editorial_champagne',
      'minimalismo_creme',
      'exposicao_marmore',
      'seda_dourada',
      'macro_detalhes',
    ],
    commercialStatusLabel: 'Pendente para confirmação da proprietária',
    pendingFields: ['Nome oficial', 'Preço em Kz', 'Material exato', 'Quantidade em stock'],
  },
];

/**
 * Constrói os rascunhos base do catálogo a partir dos 7 modelos reais fotografados (MOD-01 a MOD-07).
 * Fonte única de verdade: sem preços inventados, sem stock inventado e ocultos por defeito
 * até confirmação explícita da proprietária no painel administrativo.
 */
export function buildRealCatalogSeedProducts() {
  return REAL_EARRING_MODELS.map((model) => {
    const gallery = [
      model.studioImageUrl,
      model.alternateStudioImageUrl,
      model.macroDetailImageUrl,
    ].filter((u): u is string => Boolean(u));

    return {
      id: model.suggestedProductId,
      sku: `VA-${model.modelCode}`,
      name: model.provisionalVisualTitle,
      categoryId: model.categoryId,
      categoryName: model.categoryName,
      description: model.visualSummary,
      priceAoa: 0,
      stock: 0,
      imageUrl: model.studioImageUrl,
      galleryUrls: gallery.length > 0 ? gallery : [model.studioImageUrl],
      featured: false,
      isNew: false,
      isBestSeller: false,
      salesCount: 0,
      isPromotion: false,
      isOwnerSuggestion: false,
      ownerConfirmed: false,
      active: false,
      material: '',
    };
  });
}
