export type PaymentMethod = 'multicaixa_express' | 'dinheiro_fisico';

export type OrderStatus =
  | 'nova'
  | 'aguardando_confirmacao'
  | 'aguardando_pagamento'
  | 'pagamento_confirmado'
  | 'em_preparacao'
  | 'em_entrega'
  | 'concluida'
  | 'cancelada'
  | 'pendente'
  | 'confirmado'
  | 'entregue'
  | 'cancelado';

export type UserRole = 'customer' | 'admin';

export type StorageProvider = 'local_server' | 'firebase_storage';

export type CampaignFormat =
  | 'square_1080'
  | 'story_1080_1920'
  | 'landscape_1200_628'
  | 'store_1_1'
  | 'catalog_4_5'
  | 'whatsapp_9_16'
  | 'instagram_1_1'
  | 'instagram_4_5'
  | 'facebook_1_1'
  | 'facebook_191_1';

export type ImageProviderId =
  | 'gemini'
  | 'zai'
  | 'groq'
  | 'openrouter'
  | 'bria'
  | 'clipdrop'
  | 'aihorde'
  | 'pixelcut'
  | 'pollinations'
  | 'requesty'
  | 'ovh'
  | 'wavespeed'
  | 'piapi'
  | 'nvidia'
  | 'apimix'
  | 'huggingface'
  | 'cloudflare';

export type ProviderModality = 'image_edit' | 'vision' | 'text' | 'vision_and_text';

export type ProviderPricingMode =
  | 'free_tier'
  | 'free_quota_limited'
  | 'paid_per_use'
  | 'unverified';

export type ProviderAvailability =
  | 'ready'
  | 'missing_key'
  | 'paid_locked'
  | 'quota_exhausted'
  | 'pending'
  | 'unsupported_editing'
  | 'unverified_model';

export interface ImageProviderCapability {
  providerId: ImageProviderId;
  providerLabel: string;
  modelId: string;
  modelLabel: string;
  modality?: ProviderModality;
  supportsImageInput: boolean;
  supportsImageEditing: boolean;
  supportsMask: boolean;
  supportsMultipleReferences: boolean;
  maxImageSizeBytes: number;
  pricingMode: ProviderPricingMode;
  pricingNote: string;
  availability: ProviderAvailability;
  envConfigured: boolean;
  verifiedStatusNote: string;
  dailyLimit?: number;
  dailyUsed?: number;
  dailyScope?: string;
  finiteCreditsWarning?: string;
  licenseNote?: string;
}

export interface AiProductAnalysis {
  jewelryType: string;
  colors: string[];
  shape: string;
  apparentMaterials: string[];
  decorativeElements: string[];
  preservationChecklist: string[];
  artisticDirection: string;
  recommendedSceneId: string;
  providerId: ImageProviderId;
  modelId: string;
}

export interface AiUsageLog {
  id: string;
  providerId: ImageProviderId;
  modelId: string;
  phase: 'analyze' | 'edit' | 'health_check' | 'copy';
  status: 'success' | 'blocked_cost_control' | 'error';
  durationMs: number;
  pricingMode: ProviderPricingMode;
  note: string;
  errorMessage?: string;
  performedByUid: string;
  performedByEmail: string;
  createdAt?: unknown;
}

export interface StudioQuotaSettings {
  monthlyLimit: number;
  allowPaidProviders: boolean;
  maxImageUploadMb: number;
  updatedByEmail?: string;
  updatedAt?: unknown;
}

export interface StudioSceneOption {
  id: string;
  name: string;
  subtitle: string;
  imageUrl?: string;
  isProceduralCanvas?: boolean;
  backdropPalette: [string, string, string];
  promptHint: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  displayOrder: number;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  sku?: string;
  name: string;
  categoryId: string;
  categoryName: string;
  description: string;
  priceAoa: number;
  compareAtPriceAoa?: number;
  stock: number;
  imageUrl: string;
  galleryUrls?: string[];
  featured: boolean;
  isNew?: boolean;
  isBestSeller?: boolean;
  salesCount?: number;
  isPromotion?: boolean;
  isOwnerSuggestion?: boolean;
  specialCollection?: string;
  ownerConfirmed?: boolean;
  active: boolean;
  material: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  unitPriceAoa: number;
  quantity: number;
  subtotalAoa: number;
  imageUrl: string;
}

export interface OrderHistoryEntry {
  id: string;
  orderId: string;
  fromStatus: string;
  toStatus: OrderStatus;
  note: string;
  changedByUid: string;
  changedByEmail: string;
  createdAt?: unknown;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  province?: string;
  municipality?: string;
  neighborhood?: string;
  deliveryAddress: string;
  city: string;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  itemCount: number;
  subtotalAoa?: number;
  deliveryFeeAoa?: number;
  deliveryOption?: string;
  totalAoa: number;
  stockDeducted?: boolean;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type StockMovementType = 'entrada' | 'saida' | 'ajuste' | 'venda' | 'estorno';

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  type: StockMovementType;
  delta: number;
  previousStock: number;
  newStock: number;
  reason: string;
  referenceOrderNumber?: string;
  performedByUid: string;
  performedByEmail: string;
  createdAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  city: string;
  address: string;
  role: UserRole;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomerSummary {
  key: string;
  uid?: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  address: string;
  orderCount: number;
  totalSpentAoa: number;
  lastOrderAt?: unknown;
  orders: Order[];
}

export type BrandAssetKind =
  | 'logo'
  | 'banner_hero'
  | 'banner_promo'
  | 'campaign'
  | 'product_photo'
  | 'gallery';

export type AssetApprovalStatus = 'draft' | 'approved' | 'rejected';

export type VisualPipelineStage = 'original' | 'edited' | 'approved' | 'published';

export type CatalogCompositionStyle =
  | 'editorial_champagne'
  | 'minimalismo_creme'
  | 'exposicao_marmore'
  | 'seda_dourada'
  | 'macro_detalhes';

export interface BrandAsset {
  id: string;
  title: string;
  kind: BrandAssetKind;
  imageUrl: string;
  status: AssetApprovalStatus;
  publishedToStore: boolean;
  pipelineStage?: VisualPipelineStage;
  originalImageUrl?: string;
  editedImageUrl?: string;
  compositionStyle?: CatalogCompositionStyle;
  modelCode?: string;
  duplicateOfAssetId?: string;
  qualityNote?: string;
  isPrimaryProductPhoto?: boolean;
  linkedProductId?: string;
  notes?: string;
  createdByUid: string;
  createdByEmail: string;
  approvedByEmail?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type HeroSlideTargetType = 'route' | 'category' | 'collection' | 'whatsapp';

export type HeroSlideZoomStyle = 'ken_burns_in' | 'ken_burns_out' | 'drift_left' | 'drift_right';

export type HeroSlideScrimTone = 'warm_cream' | 'champagne_editorial';

export interface HeroSlideConfig {
  id: string;
  order: number;
  active: boolean;
  status: AssetApprovalStatus;
  publishedToStore: boolean;
  eyebrow: string;
  title: string;
  subtitle?: string;
  description: string;
  ctaLabel: string;
  ctaTargetType: HeroSlideTargetType;
  ctaTargetValue: string;
  secondaryCtaLabel?: string;
  desktopImageUrl: string;
  mobileImageUrl: string;
  imageAlt: string;
  focalPointDesktop?: string;
  focalPointMobile?: string;
  zoomStyle?: HeroSlideZoomStyle;
  scrimTone?: HeroSlideScrimTone;
  updatedAt?: unknown;
}

export interface BrandIdentityDraft {
  id: string;
  logoVariant: 'horizontal' | 'vertical' | 'emblem';
  slogan: string;
  primaryColor: string;
  accentColor: string;
  typographyDisplay: string;
  typographyEditorial: string;
  heroBannerDesktopUrl: string;
  heroBannerMobileUrl: string;
  promoBannerUrl: string;
  heroSlidesDraft?: HeroSlideConfig[];
  updatedByEmail: string;
  updatedAt?: unknown;
}

export interface AdminMarkerRecord {
  uid: string;
  email: string;
  role: 'test_admin' | 'store_owner' | 'manager';
  active: boolean;
  createdAt?: unknown;
}

export interface MarketingCampaign {
  id: string;
  title: string;
  productId: string;
  productName: string;
  format: CampaignFormat;
  headline: string;
  caption: string;
  imageUrl: string;
  status?: AssetApprovalStatus;
  approvedByEmail?: string;
  publishedToProduct?: boolean;
  isEditorialOnly: true;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DeliveryMethodConfig {
  id: string;
  label: string;
  feeAoa: number;
  note: string;
  active: boolean;
}

export interface StoreSettings {
  brandName: string;
  slogan: string;
  location: string;
  whatsapp: string;
  contactEmail: string;
  currency: 'AOA';
  paymentMethods: PaymentMethod[];
  storageProvider: StorageProvider;
  logoVariant?: 'horizontal' | 'vertical' | 'emblem';
  businessHours?: string;
  paymentInstructions?: string;
  lowStockThreshold?: number;
  deliveryZones?: DeliveryMethodConfig[];
  publishedHeroDesktopUrl?: string;
  publishedHeroMobileUrl?: string;
  publishedPromoBannerUrl?: string;
  publishedPrimaryColor?: string;
  publishedAccentColor?: string;
  publishedIdentityUpdatedAt?: string;
  publishedHeroSlides?: HeroSlideConfig[];
  updatedAt?: unknown;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}

export type CatalogCollectionTab =
  | 'todos'
  | 'destaques'
  | 'novidades'
  | 'sugestoes_proprietaria'
  | 'colecoes_especiais'
  | 'mais_vendidos'
  | 'promocoes';

export type CatalogSortOption = 'recentes' | 'menor_preco' | 'maior_preco' | 'populares';

export type AppRoute =
  | 'boutique'
  | 'produtos'
  | 'produto'
  | 'sobre'
  | 'contactos'
  | 'conta';
