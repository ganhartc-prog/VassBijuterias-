import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { isAuthorizedAdminUidForEmail } from '../config/admins';
import { getApiUrl } from '../config/api';
import {
  BRAND_INFO,
  DEFAULT_HERO_SLIDES,
  DELIVERY_ZONES,
  INITIAL_CATEGORIES,
  VISUAL_ASSETS,
} from '../config/brand';
import { buildVassStudioSeedProducts } from '../config/vassStudioAssets';
import { auth, db } from '../config/firebase';
import { handleFirestoreError, OperationType } from '../security/firestoreErrors';
import type {
  AdminMarkerRecord,
  AiUsageLog,
  AssetApprovalStatus,
  BrandAsset,
  BrandAssetKind,
  BrandIdentityDraft,
  CartItem,
  CatalogCompositionStyle,
  Category,
  HeroSlideConfig,
  MarketingCampaign,
  Order,
  OrderHistoryEntry,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  Product,
  StockMovement,
  StockMovementType,
  StoreSettings,
  StudioQuotaSettings,
  UserProfile,
  VisualPipelineStage,
} from '../types';
import { BLUEPRINT_LIMITS, isSafeMediaUrl, sanitizeText, slugifyId } from '../utils/formatters';

async function getVerifiedBearerToken(options?: { allowAdminUid?: boolean }): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Inicie sessão para continuar.');
  }
  const allowedByAdminUid =
    options?.allowAdminUid === true &&
    isAuthorizedAdminUidForEmail(currentUser.uid, currentUser.email);
  if (!currentUser.emailVerified && !allowedByAdminUid) {
    throw new Error('Inicie sessão com uma conta verificada para continuar.');
  }
  return currentUser.getIdToken();
}

export interface BackendAdminSessionResult {
  authorized: boolean;
  code: 'authorized' | 'unauthenticated' | 'email_unverified' | 'forbidden_admin';
  uid?: string;
  email?: string;
  role?: string;
  label?: string;
}

export async function verifyAdminSessionBackend(): Promise<BackendAdminSessionResult> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    return { authorized: false, code: 'unauthenticated' };
  }
  if (!currentUser.emailVerified && !isAuthorizedAdminUidForEmail(currentUser.uid, currentUser.email)) {
    return { authorized: false, code: 'email_unverified', uid: currentUser.uid, email: currentUser.email ?? undefined };
  }
  try {
    const token = await currentUser.getIdToken();
    const res = await fetch(getApiUrl('/api/admin/session'), {
      headers: { Authorization: `Bearer ${token}` },
    });
    const payload = (await res.json()) as Partial<BackendAdminSessionResult> & { code?: string };
    if (!res.ok || !payload.authorized) {
      const code =
        payload.code === 'email_unverified' ||
        payload.code === 'unauthenticated' ||
        payload.code === 'forbidden_admin'
          ? payload.code
          : res.status === 401
            ? 'unauthenticated'
            : 'forbidden_admin';
      return { authorized: false, code };
    }
    return {
      authorized: true,
      code: 'authorized',
      uid: payload.uid,
      email: payload.email,
      role: payload.role,
      label: payload.label,
    };
  } catch {
    return { authorized: false, code: 'forbidden_admin' };
  }
}

export async function fetchCategories(): Promise<Category[]> {
  const path = 'categories';
  try {
    const q = query(collection(db, path), orderBy('displayOrder', 'asc'), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertCategory(
  category: Omit<Category, 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const id = slugifyId(category.id || category.name);
  const path = `categories/${id}`;
  try {
    const ref = doc(db, 'categories', id);
    const existing = await getDoc(ref);
    const payload = {
      id,
      name: sanitizeText(category.name, BLUEPRINT_LIMITS.categoryNameMaxLength),
      slug: id,
      description: sanitizeText(category.description, 280),
      imageUrl: isSafeMediaUrl(category.imageUrl)
        ? category.imageUrl
        : INITIAL_CATEGORIES[0].imageUrl,
      displayOrder: Math.max(0, Math.min(100, Math.round(category.displayOrder))),
      active: Boolean(category.active),
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeCategory(categoryId: string): Promise<void> {
  const path = `categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchProducts(): Promise<Product[]> {
  const path = 'products';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertProduct(
  product: Omit<Product, 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = slugifyId(product.id || product.name);
  const path = `products/${id}`;
  try {
    const ref = doc(db, 'products', id);
    const existing = await getDoc(ref);
    const primaryImage = product.imageUrl.trim();
    if (!isSafeMediaUrl(primaryImage)) {
      throw new Error('Selecione ou informe uma fotografia válida antes de guardar a peça.');
    }

    const validGallery = Array.isArray(product.galleryUrls)
      ? product.galleryUrls.filter((u) => isSafeMediaUrl(u)).slice(0, 5)
      : [];

    const priceAoa = Number.isFinite(product.priceAoa) ? Math.max(0, Math.round(product.priceAoa)) : 0;
    const stock = Number.isFinite(product.stock) ? Math.max(0, Math.round(product.stock)) : 0;
    const ownerConfirmed = Boolean(product.ownerConfirmed);
    const active = Boolean(product.active);

    if (active && (!ownerConfirmed || priceAoa <= 0)) {
      throw new Error(
        'Para publicar uma peça visível na loja é necessário confirmar os dados pela proprietária e definir um preço real superior a 0 Kz.',
      );
    }

    const isPromotion =
      !active || !ownerConfirmed || priceAoa <= 0
        ? false
        : Boolean(product.isPromotion) ||
          (typeof product.compareAtPriceAoa === 'number' && product.compareAtPriceAoa > priceAoa);

    const payload: Record<string, unknown> = {
      id,
      sku: sanitizeText(
        product.sku || id.toUpperCase().slice(0, 16),
        40,
      ),
      name: sanitizeText(product.name, BLUEPRINT_LIMITS.nameMaxLength),
      categoryId: slugifyId(product.categoryId),
      categoryName: sanitizeText(product.categoryName, BLUEPRINT_LIMITS.categoryNameMaxLength),
      description: sanitizeText(product.description ?? '', BLUEPRINT_LIMITS.descriptionMaxLength),
      priceAoa,
      stock,
      imageUrl: primaryImage,
      galleryUrls: validGallery.length > 0 ? validGallery : [primaryImage],
      featured: Boolean(product.featured),
      isNew: Boolean(product.isNew),
      isBestSeller: Boolean(product.isBestSeller),
      salesCount:
        typeof product.salesCount === 'number'
          ? Math.max(0, Math.round(product.salesCount))
          : existing.exists() && typeof existing.data().salesCount === 'number'
            ? existing.data().salesCount
            : 0,
      isPromotion,
      isOwnerSuggestion: Boolean(product.isOwnerSuggestion),
      ownerConfirmed,
      active,
      material: sanitizeText(product.material ?? '', BLUEPRINT_LIMITS.materialMaxLength),
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (product.specialCollection && product.specialCollection.trim()) {
      payload.specialCollection = sanitizeText(product.specialCollection, 80);
    }
    if (
      typeof product.compareAtPriceAoa === 'number' &&
      product.compareAtPriceAoa > priceAoa &&
      priceAoa > 0
    ) {
      payload.compareAtPriceAoa = Math.round(product.compareAtPriceAoa);
    }
    await setDoc(ref, payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeProduct(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function recordStockMovementBackend(params: {
  productId: string;
  type: Extract<StockMovementType, 'entrada' | 'saida' | 'ajuste'>;
  quantity: number;
  reason: string;
}): Promise<{
  movementId: string;
  productId: string;
  previousStock: number;
  newStock: number;
  delta: number;
}> {
  const token = await getVerifiedBearerToken({ allowAdminUid: true });
  const res = await fetch(getApiUrl('/api/admin/stock/movement'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as {
    movementId?: string;
    productId?: string;
    previousStock?: number;
    newStock?: number;
    delta?: number;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Falha na operação de stock.');
  }
  return {
    movementId: data.movementId ?? '',
    productId: data.productId ?? params.productId,
    previousStock: data.previousStock ?? 0,
    newStock: data.newStock ?? 0,
    delta: data.delta ?? 0,
  };
}

export async function fetchStockMovementsAdmin(): Promise<StockMovement[]> {
  const path = 'stockMovements';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<StockMovement, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface SeedCatalogResult {
  createdCategories: number;
  skippedCategories: number;
  createdProducts: number;
  skippedProducts: number;
  createdSettings: boolean;
}

/**
 * Ação explícita e IDEMPOTENTE da administração para inicializar apenas os documentos
 * em falta no Firestore (categorias base, as 7 peças reais de estúdio VASS-001..VASS-007
 * ocultas sem preço/stock inventados e definições gerais).
 * Nunca sobrescreve nem apaga peças existentes (incluindo MOD-01..MOD-07 já em produção).
 */
export async function seedInitialCatalogAdmin(): Promise<SeedCatalogResult> {
  let activePath = 'categories';
  try {
    const [existingCatsSnap, existingProdsSnap, existingSettingsSnap] = await Promise.all([
      getDocs(collection(db, 'categories')),
      getDocs(collection(db, 'products')),
      getDoc(doc(db, 'storeSettings', 'general')),
    ]);

    const existingCatIds = new Set(existingCatsSnap.docs.map((d) => d.id));
    const existingProdIds = new Set(existingProdsSnap.docs.map((d) => d.id));
    const existingProdSkus = new Set(
      existingProdsSnap.docs
        .map((d) => (d.data()?.sku as string | undefined)?.trim().toUpperCase())
        .filter((s): s is string => Boolean(s)),
    );

    const batch = writeBatch(db);
    let createdCategories = 0;
    let skippedCategories = 0;
    let createdProducts = 0;
    let skippedProducts = 0;
    let createdSettings = false;
    const targetPaths: string[] = [];

    for (const cat of INITIAL_CATEGORIES) {
      if (existingCatIds.has(cat.id)) {
        skippedCategories += 1;
        continue;
      }
      const catRef = doc(db, 'categories', cat.id);
      batch.set(catRef, {
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        imageUrl: cat.imageUrl,
        displayOrder: cat.displayOrder,
        active: cat.active,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      createdCategories += 1;
      targetPaths.push(`categories/${cat.id}`);
    }

    const vassStudioProducts = buildVassStudioSeedProducts();
    for (const prod of vassStudioProducts) {
      const normalizedSku = (prod.sku || '').trim().toUpperCase();
      if (existingProdIds.has(prod.id) || (normalizedSku && existingProdSkus.has(normalizedSku))) {
        skippedProducts += 1;
        continue;
      }
      const prodRef = doc(db, 'products', prod.id);
      batch.set(prodRef, {
        id: prod.id,
        sku: prod.sku || `VA-${prod.id.slice(0, 8).toUpperCase()}`,
        name: prod.name,
        categoryId: prod.categoryId,
        categoryName: prod.categoryName,
        description: prod.description,
        priceAoa: 0,
        stock: 0,
        imageUrl: prod.imageUrl,
        galleryUrls: prod.galleryUrls && prod.galleryUrls.length > 0 ? prod.galleryUrls : [prod.imageUrl],
        featured: false,
        isNew: false,
        isBestSeller: false,
        salesCount: 0,
        isPromotion: false,
        isOwnerSuggestion: false,
        ownerConfirmed: false,
        active: false,
        material: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      createdProducts += 1;
      targetPaths.push(`products/${prod.id}`);
    }

    if (!existingSettingsSnap.exists()) {
      const settingsRef = doc(db, 'storeSettings', 'general');
      batch.set(settingsRef, {
        brandName: BRAND_INFO.name,
        slogan: BRAND_INFO.slogan,
        location: BRAND_INFO.location,
        whatsapp: BRAND_INFO.whatsappDisplay,
        contactEmail: BRAND_INFO.email,
        currency: 'AOA',
        paymentMethods: ['multicaixa_express', 'dinheiro_fisico'],
        storageProvider: 'local_server',
        logoVariant: 'horizontal',
        businessHours: 'Segunda a Sábado · 08h30 às 18h00',
        paymentInstructions:
          'Multicaixa Express após confirmação pelo WhatsApp ou dinheiro físico no ato da entrega.',
        lowStockThreshold: 5,
        deliveryZones: DELIVERY_ZONES.map((z) => ({ ...z, active: true })),
        updatedAt: serverTimestamp(),
      });
      createdSettings = true;
      targetPaths.push('storeSettings/general');
    }

    if (targetPaths.length === 0) {
      return {
        createdCategories,
        skippedCategories,
        createdProducts,
        skippedProducts,
        createdSettings,
      };
    }

    activePath = targetPaths.length <= 3 ? targetPaths.join(', ') : `batch(${targetPaths.length}): ${targetPaths.slice(0, 3).join(', ')}...`;
    await batch.commit();

    return {
      createdCategories,
      skippedCategories,
      createdProducts,
      skippedProducts,
      createdSettings,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, activePath);
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchAllUsersAdmin(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserProfile(params: {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  city: string;
  address: string;
}): Promise<void> {
  const path = `users/${params.uid}`;
  try {
    const ref = doc(db, 'users', params.uid);
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        uid: params.uid,
        displayName: sanitizeText(params.displayName, 80),
        email: sanitizeText(params.email, 160),
        phone: sanitizeText(params.phone, BLUEPRINT_LIMITS.phoneMaxLength),
        city: sanitizeText(params.city || 'Caála, Huambo', BLUEPRINT_LIMITS.cityMaxLength),
        address: sanitizeText(params.address, BLUEPRINT_LIMITS.addressMaxLength),
        role: 'customer',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: sanitizeText(params.displayName, 80),
        phone: sanitizeText(params.phone, BLUEPRINT_LIMITS.phoneMaxLength),
        city: sanitizeText(params.city || 'Caála, Huambo', BLUEPRINT_LIMITS.cityMaxLength),
        address: sanitizeText(params.address, BLUEPRINT_LIMITS.addressMaxLength),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface CheckoutOrderResult {
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
  subtotalAoa: number;
  deliveryFeeAoa: number;
  deliveryOption: string;
  totalAoa: number;
  customerName: string;
  customerPhone: string;
  locationLabel: string;
  paymentMethod: PaymentMethod;
  notes: string;
  whatsappPhone: string;
  paymentInstructions: string;
  lines: Array<{
    productId: string;
    name: string;
    quantity: number;
    unitPriceAoa: number;
    lineTotalAoa: number;
  }>;
}

export async function createCustomerOrder(params: {
  customerName: string;
  customerPhone: string;
  province: string;
  municipality: string;
  neighborhood: string;
  paymentMethod: PaymentMethod;
  deliveryZoneId?: string;
  notes?: string;
  items: CartItem[];
}): Promise<CheckoutOrderResult> {
  const token = await getVerifiedBearerToken();
  const fullCity = `${params.municipality}, ${params.province}`;
  const res = await fetch(getApiUrl('/api/orders/checkout'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      customerName: params.customerName,
      customerPhone: params.customerPhone,
      province: params.province,
      municipality: params.municipality,
      neighborhood: params.neighborhood,
      city: fullCity,
      deliveryAddress: params.neighborhood,
      paymentMethod: params.paymentMethod,
      deliveryZoneId: params.deliveryZoneId ?? 'levantamento_caala',
      notes: params.notes ?? '',
      items: params.items.map((item) => ({
        productId: item.product.id,
        quantity: item.quantity,
      })),
    }),
  });

  const data = (await res.json()) as Partial<CheckoutOrderResult> & { error?: string };
  if (!res.ok || !data.orderId || !data.orderNumber) {
    throw new Error(data.error || 'Não foi possível registar a encomenda.');
  }
  return {
    orderId: data.orderId,
    orderNumber: data.orderNumber,
    status: data.status ?? 'aguardando_confirmacao',
    subtotalAoa: data.subtotalAoa ?? 0,
    deliveryFeeAoa: data.deliveryFeeAoa ?? 0,
    deliveryOption: data.deliveryOption ?? '',
    totalAoa: data.totalAoa ?? 0,
    customerName: data.customerName ?? params.customerName,
    customerPhone: data.customerPhone ?? params.customerPhone,
    locationLabel:
      data.locationLabel ?? `${params.neighborhood}, ${params.municipality}, ${params.province}`,
    paymentMethod: data.paymentMethod ?? params.paymentMethod,
    notes: data.notes ?? params.notes ?? '',
    whatsappPhone: data.whatsappPhone ?? BRAND_INFO.whatsappDisplay,
    paymentInstructions: data.paymentInstructions ?? '',
    lines: Array.isArray(data.lines) ? data.lines : [],
  };
}

export async function fetchUserOrders(uid: string): Promise<Order[]> {
  const path = 'orders';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllOrdersAdmin(): Promise<Order[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchOrderItemsAdmin(orderId: string): Promise<OrderItem[]> {
  const path = `orders/${orderId}/items`;
  try {
    const q = query(collection(db, path), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchOrderHistoryAdmin(orderId: string): Promise<OrderHistoryEntry[]> {
  const path = `orders/${orderId}/history`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<OrderHistoryEntry, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function transitionOrderStatusBackend(params: {
  orderId: string;
  toStatus: OrderStatus;
  note?: string;
}): Promise<{
  orderId: string;
  fromStatus: string;
  toStatus: OrderStatus;
  stockDeducted: boolean;
}> {
  const token = await getVerifiedBearerToken({ allowAdminUid: true });
  const res = await fetch(getApiUrl('/api/admin/orders/transition'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as {
    orderId?: string;
    fromStatus?: string;
    toStatus?: OrderStatus;
    stockDeducted?: boolean;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Erro ao atualizar estado da encomenda.');
  }
  return {
    orderId: data.orderId ?? params.orderId,
    fromStatus: data.fromStatus ?? '',
    toStatus: data.toStatus ?? params.toStatus,
    stockDeducted: Boolean(data.stockDeducted),
  };
}

export async function fetchCampaignsAdmin(): Promise<MarketingCampaign[]> {
  const path = 'campaigns';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<MarketingCampaign, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCampaignAdmin(
  campaign: Omit<
    MarketingCampaign,
    'id' | 'createdBy' | 'createdAt' | 'updatedAt' | 'isEditorialOnly'
  >,
): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Autenticação necessária.');
  }
  const id = `camp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `campaigns/${id}`;
  try {
    const status: AssetApprovalStatus = campaign.status ?? 'draft';
    const payload: Record<string, unknown> = {
      id,
      title: sanitizeText(campaign.title, 120),
      productId: slugifyId(campaign.productId),
      productName: sanitizeText(campaign.productName, BLUEPRINT_LIMITS.nameMaxLength),
      format: campaign.format,
      headline: sanitizeText(campaign.headline, BLUEPRINT_LIMITS.headlineMaxLength),
      caption: sanitizeText(campaign.caption, BLUEPRINT_LIMITS.captionMaxLength),
      imageUrl: isSafeMediaUrl(campaign.imageUrl)
        ? campaign.imageUrl
        : VISUAL_ASSETS.earringsPedestal,
      status,
      publishedToProduct: Boolean(campaign.publishedToProduct),
      isEditorialOnly: true,
      createdBy: currentUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (status === 'approved' && currentUser.email) {
      payload.approvedByEmail = sanitizeText(currentUser.email, 160);
    }
    await setDoc(doc(db, 'campaigns', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function approveCampaignAdmin(params: {
  campaignId: string;
  status: AssetApprovalStatus;
  publishToProduct?: boolean;
}): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.email) {
    throw new Error('Autenticação administrativa necessária.');
  }
  const path = `campaigns/${params.campaignId}`;
  try {
    await updateDoc(doc(db, 'campaigns', params.campaignId), {
      status: params.status,
      approvedByEmail: sanitizeText(currentUser.email, 160),
      publishedToProduct: Boolean(params.publishToProduct),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchStoreSettings(): Promise<StoreSettings | null> {
  const path = 'storeSettings/general';
  try {
    const snap = await getDoc(doc(db, 'storeSettings', 'general'));
    if (!snap.exists()) return null;
    return snap.data() as StoreSettings;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

function sanitizeHeroSlidesList(slides?: HeroSlideConfig[]): HeroSlideConfig[] | undefined {
  if (!Array.isArray(slides)) return undefined;
  return slides.slice(0, 8).map((slide, idx) => {
    const fallback = DEFAULT_HERO_SLIDES[idx] ?? DEFAULT_HERO_SLIDES[0];
    const desktopImageUrl = isSafeMediaUrl(slide.desktopImageUrl)
      ? slide.desktopImageUrl
      : fallback.desktopImageUrl;
    const mobileImageUrl = isSafeMediaUrl(slide.mobileImageUrl)
      ? slide.mobileImageUrl
      : desktopImageUrl;
    const item: HeroSlideConfig = {
      id: slugifyId(slide.id || `slide-${idx + 1}`),
      order: typeof slide.order === 'number' ? Math.max(1, Math.min(20, Math.round(slide.order))) : idx + 1,
      active: Boolean(slide.active),
      status:
        slide.status === 'draft' || slide.status === 'approved' || slide.status === 'rejected'
          ? slide.status
          : 'draft',
      publishedToStore: slide.status === 'approved' ? Boolean(slide.publishedToStore) : false,
      eyebrow: sanitizeText(slide.eyebrow || fallback.eyebrow, 60),
      title: sanitizeText(slide.title || fallback.title, 100),
      description: sanitizeText(slide.description || fallback.description, 240),
      ctaLabel: sanitizeText(slide.ctaLabel || fallback.ctaLabel, 40),
      ctaTargetType:
        slide.ctaTargetType === 'category' ||
        slide.ctaTargetType === 'collection' ||
        slide.ctaTargetType === 'whatsapp'
          ? slide.ctaTargetType
          : 'route',
      ctaTargetValue: sanitizeText(slide.ctaTargetValue || 'produtos', 60),
      desktopImageUrl,
      mobileImageUrl,
      imageAlt: sanitizeText(slide.imageAlt || slide.title || fallback.imageAlt, 140),
      focalPointDesktop: sanitizeText(slide.focalPointDesktop || '78% 35%', 32),
      focalPointMobile: sanitizeText(slide.focalPointMobile || '50% 20%', 32),
      zoomStyle:
        slide.zoomStyle === 'ken_burns_out' ||
        slide.zoomStyle === 'drift_left' ||
        slide.zoomStyle === 'drift_right'
          ? slide.zoomStyle
          : 'ken_burns_in',
      scrimTone: slide.scrimTone === 'champagne_editorial' ? 'champagne_editorial' : 'warm_cream',
    };
    if (slide.subtitle && slide.subtitle.trim()) {
      item.subtitle = sanitizeText(slide.subtitle, 100);
    }
    if (slide.secondaryCtaLabel && slide.secondaryCtaLabel.trim()) {
      item.secondaryCtaLabel = sanitizeText(slide.secondaryCtaLabel, 40);
    }
    return item;
  });
}

export async function saveStoreSettings(
  settings: Omit<StoreSettings, 'updatedAt'>,
): Promise<void> {
  const path = 'storeSettings/general';
  try {
    const ref = doc(db, 'storeSettings', 'general');
    const existingSnap = await getDoc(ref);
    const existingData = existingSnap.exists() ? (existingSnap.data() as Partial<StoreSettings>) : {};

    const payload: Record<string, unknown> = {
      brandName: sanitizeText(settings.brandName, 60),
      slogan: sanitizeText(settings.slogan, 100),
      location: sanitizeText(settings.location, 120),
      whatsapp: sanitizeText(settings.whatsapp, 30),
      contactEmail: sanitizeText(settings.contactEmail, 160),
      currency: 'AOA',
      paymentMethods: settings.paymentMethods,
      storageProvider: settings.storageProvider,
      updatedAt: serverTimestamp(),
    };
    if (settings.logoVariant) payload.logoVariant = settings.logoVariant;
    if (settings.businessHours !== undefined) {
      payload.businessHours = sanitizeText(settings.businessHours, 140);
    }
    if (settings.paymentInstructions !== undefined) {
      payload.paymentInstructions = sanitizeText(settings.paymentInstructions, 300);
    }
    if (typeof settings.lowStockThreshold === 'number') {
      payload.lowStockThreshold = Math.max(1, Math.min(100, Math.round(settings.lowStockThreshold)));
    }
    if (Array.isArray(settings.deliveryZones)) {
      payload.deliveryZones = settings.deliveryZones.slice(0, 12).map((z) => ({
        id: slugifyId(z.id || z.label),
        label: sanitizeText(z.label, 80),
        feeAoa: Math.max(0, Math.round(z.feeAoa)),
        note: sanitizeText(z.note, 140),
        active: Boolean(z.active),
      }));
    }

    const heroDesktop = settings.publishedHeroDesktopUrl ?? existingData.publishedHeroDesktopUrl;
    const heroMobile = settings.publishedHeroMobileUrl ?? existingData.publishedHeroMobileUrl;
    const promoBanner = settings.publishedPromoBannerUrl ?? existingData.publishedPromoBannerUrl;
    const primaryColor = settings.publishedPrimaryColor ?? existingData.publishedPrimaryColor;
    const accentColor = settings.publishedAccentColor ?? existingData.publishedAccentColor;
    const identityUpdatedAt =
      settings.publishedIdentityUpdatedAt ?? existingData.publishedIdentityUpdatedAt;
    const heroSlides = sanitizeHeroSlidesList(
      settings.publishedHeroSlides ?? existingData.publishedHeroSlides,
    );

    if (heroDesktop && isSafeMediaUrl(heroDesktop)) {
      payload.publishedHeroDesktopUrl = heroDesktop;
    }
    if (heroMobile && isSafeMediaUrl(heroMobile)) {
      payload.publishedHeroMobileUrl = heroMobile;
    }
    if (promoBanner && isSafeMediaUrl(promoBanner)) {
      payload.publishedPromoBannerUrl = promoBanner;
    }
    if (primaryColor) payload.publishedPrimaryColor = sanitizeText(primaryColor, 20);
    if (accentColor) payload.publishedAccentColor = sanitizeText(accentColor, 20);
    if (identityUpdatedAt) payload.publishedIdentityUpdatedAt = sanitizeText(identityUpdatedAt, 60);
    if (heroSlides) payload.publishedHeroSlides = heroSlides;

    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchBrandAssetsAdmin(): Promise<BrandAsset[]> {
  const path = 'brandAssets';
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<BrandAsset, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertBrandAssetAdmin(params: {
  id?: string;
  title: string;
  kind: BrandAssetKind;
  imageUrl: string;
  status?: AssetApprovalStatus;
  publishedToStore?: boolean;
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
}): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.email) {
    throw new Error('Autenticação administrativa necessária.');
  }
  const id = params.id
    ? slugifyId(params.id)
    : `asset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `brandAssets/${id}`;
  try {
    const ref = doc(db, 'brandAssets', id);
    const existing = await getDoc(ref);
    const status: AssetApprovalStatus = params.status ?? 'draft';
    const publishedToStore = status === 'approved' ? Boolean(params.publishedToStore) : false;
    const derivedStage: VisualPipelineStage =
      params.pipelineStage ??
      (publishedToStore ? 'published' : status === 'approved' ? 'approved' : 'edited');

    const payload: Record<string, unknown> = {
      id,
      title: sanitizeText(params.title, 120),
      kind: params.kind,
      imageUrl: isSafeMediaUrl(params.imageUrl)
        ? params.imageUrl
        : VISUAL_ASSETS.earringsPedestal,
      status,
      publishedToStore,
      pipelineStage: derivedStage,
      createdByUid: existing.exists() ? existing.data().createdByUid : currentUser.uid,
      createdByEmail: existing.exists()
        ? existing.data().createdByEmail
        : sanitizeText(currentUser.email, 160),
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.originalImageUrl && isSafeMediaUrl(params.originalImageUrl)) {
      payload.originalImageUrl = params.originalImageUrl;
    }
    if (params.editedImageUrl && isSafeMediaUrl(params.editedImageUrl)) {
      payload.editedImageUrl = params.editedImageUrl;
    }
    if (params.compositionStyle) {
      payload.compositionStyle = params.compositionStyle;
    }
    if (params.modelCode && params.modelCode.trim()) {
      payload.modelCode = sanitizeText(params.modelCode, 40);
    }
    if (params.duplicateOfAssetId && params.duplicateOfAssetId.trim()) {
      payload.duplicateOfAssetId = slugifyId(params.duplicateOfAssetId);
    }
    if (params.qualityNote !== undefined && params.qualityNote.trim()) {
      payload.qualityNote = sanitizeText(params.qualityNote, 240);
    }
    if (typeof params.isPrimaryProductPhoto === 'boolean') {
      payload.isPrimaryProductPhoto = params.isPrimaryProductPhoto;
    }
    if (params.linkedProductId) {
      payload.linkedProductId = slugifyId(params.linkedProductId);
    }
    if (params.notes !== undefined) {
      payload.notes = sanitizeText(params.notes, 240);
    }
    if (status === 'approved') {
      payload.approvedByEmail = sanitizeText(currentUser.email, 160);
    }
    await setDoc(ref, payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateBrandAssetStatusAdmin(params: {
  assetId: string;
  status: AssetApprovalStatus;
  publishedToStore: boolean;
  pipelineStage?: VisualPipelineStage;
  isPrimaryProductPhoto?: boolean;
  compositionStyle?: CatalogCompositionStyle;
  editedImageUrl?: string;
  notes?: string;
  linkedProductId?: string;
}): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.email) {
    throw new Error('Autenticação administrativa necessária.');
  }
  const path = `brandAssets/${params.assetId}`;
  try {
    const published = params.status === 'approved' ? Boolean(params.publishedToStore) : false;
    const payload: Record<string, unknown> = {
      status: params.status,
      publishedToStore: published,
      pipelineStage:
        params.pipelineStage ??
        (published ? 'published' : params.status === 'approved' ? 'approved' : 'edited'),
      approvedByEmail: sanitizeText(currentUser.email, 160),
      updatedAt: serverTimestamp(),
    };
    if (params.linkedProductId) {
      payload.linkedProductId = slugifyId(params.linkedProductId);
    }
    if (typeof params.isPrimaryProductPhoto === 'boolean') {
      payload.isPrimaryProductPhoto = params.isPrimaryProductPhoto;
    }
    if (params.compositionStyle) {
      payload.compositionStyle = params.compositionStyle;
    }
    if (params.editedImageUrl && isSafeMediaUrl(params.editedImageUrl)) {
      payload.editedImageUrl = params.editedImageUrl;
      payload.imageUrl = params.editedImageUrl;
    }
    if (params.notes !== undefined) {
      payload.notes = sanitizeText(params.notes, 240);
    }
    await updateDoc(doc(db, 'brandAssets', params.assetId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBrandAssetAdmin(assetId: string): Promise<void> {
  const path = `brandAssets/${assetId}`;
  try {
    await deleteDoc(doc(db, 'brandAssets', assetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function associateApprovedImageToProductAdmin(params: {
  productId: string;
  imageUrl: string;
  title?: string;
  setAsPrimary?: boolean;
  originalImageUrl?: string;
  compositionStyle?: CatalogCompositionStyle;
  modelCode?: string;
}): Promise<void> {
  const productRef = doc(db, 'products', params.productId);
  const path = `products/${params.productId}`;
  try {
    if (!isSafeMediaUrl(params.imageUrl)) {
      throw new Error('URL de imagem inválida para associar ao produto.');
    }
    const snap = await getDoc(productRef);
    if (!snap.exists()) {
      throw new Error('Produto não encontrado no catálogo oficial.');
    }
    const data = snap.data() as Product;
    const currentGallery = Array.isArray(data.galleryUrls) ? [...data.galleryUrls] : [];
    const deduped = currentGallery.filter((u) => u !== params.imageUrl);
    const nextGallery = params.setAsPrimary
      ? [params.imageUrl, ...deduped].slice(0, 5)
      : [...deduped, params.imageUrl].slice(0, 5);
    const nextPrimary = params.setAsPrimary ? params.imageUrl : data.imageUrl;

    await updateDoc(productRef, {
      imageUrl: nextPrimary,
      galleryUrls: nextGallery.length > 0 ? nextGallery : [nextPrimary],
      updatedAt: serverTimestamp(),
    });

    await upsertBrandAssetAdmin({
      title: params.title || `Foto aprovada — ${data.name}`,
      kind: 'product_photo',
      imageUrl: params.imageUrl,
      originalImageUrl: params.originalImageUrl,
      editedImageUrl: params.imageUrl,
      compositionStyle: params.compositionStyle,
      modelCode: params.modelCode,
      isPrimaryProductPhoto: Boolean(params.setAsPrimary),
      pipelineStage: 'published',
      status: 'approved',
      publishedToStore: true,
      linkedProductId: params.productId,
      notes: 'Associada diretamente ao catálogo oficial.',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeImageFromProductGalleryAdmin(params: {
  productId: string;
  imageUrl: string;
}): Promise<void> {
  const productRef = doc(db, 'products', params.productId);
  const path = `products/${params.productId}`;
  try {
    const snap = await getDoc(productRef);
    if (!snap.exists()) {
      throw new Error('Produto não encontrado no catálogo oficial.');
    }
    const data = snap.data() as Product;
    const currentGallery = Array.isArray(data.galleryUrls) ? [...data.galleryUrls] : [data.imageUrl];
    const remaining = currentGallery.filter((u) => u !== params.imageUrl);
    if (remaining.length === 0) {
      throw new Error('O produto precisa manter pelo menos uma fotografia.');
    }
    const nextPrimary = data.imageUrl === params.imageUrl ? remaining[0] : data.imageUrl;
    await updateDoc(productRef, {
      imageUrl: nextPrimary,
      galleryUrls: remaining,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchBrandIdentityDraftAdmin(): Promise<BrandIdentityDraft | null> {
  const path = 'brandIdentityDraft/current';
  try {
    const snap = await getDoc(doc(db, 'brandIdentityDraft', 'current'));
    if (!snap.exists()) return null;
    return snap.data() as BrandIdentityDraft;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveBrandIdentityDraftAdmin(
  draft: Omit<BrandIdentityDraft, 'id' | 'updatedByEmail' | 'updatedAt'>,
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.email) {
    throw new Error('Autenticação administrativa necessária.');
  }
  const path = 'brandIdentityDraft/current';
  try {
    const payload: Record<string, unknown> = {
      id: 'current',
      logoVariant: draft.logoVariant,
      slogan: sanitizeText(draft.slogan, 100),
      primaryColor: sanitizeText(draft.primaryColor, 20),
      accentColor: sanitizeText(draft.accentColor, 20),
      typographyDisplay: sanitizeText(draft.typographyDisplay, 60),
      typographyEditorial: sanitizeText(draft.typographyEditorial, 60),
      heroBannerDesktopUrl: isSafeMediaUrl(draft.heroBannerDesktopUrl)
        ? draft.heroBannerDesktopUrl
        : VISUAL_ASSETS.heroDesktop,
      heroBannerMobileUrl: isSafeMediaUrl(draft.heroBannerMobileUrl)
        ? draft.heroBannerMobileUrl
        : VISUAL_ASSETS.heroMobile,
      promoBannerUrl: isSafeMediaUrl(draft.promoBannerUrl)
        ? draft.promoBannerUrl
        : VISUAL_ASSETS.bannerPromocoes,
      updatedByEmail: sanitizeText(currentUser.email, 160),
      updatedAt: serverTimestamp(),
    };
    const sanitizedSlides = sanitizeHeroSlidesList(draft.heroSlidesDraft);
    if (sanitizedSlides) {
      payload.heroSlidesDraft = sanitizedSlides;
    }
    await setDoc(doc(db, 'brandIdentityDraft', 'current'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function publishBrandIdentityToStoreAdmin(params: {
  draft: Omit<BrandIdentityDraft, 'id' | 'updatedByEmail' | 'updatedAt'>;
  currentSettings: StoreSettings | null;
}): Promise<StoreSettings> {
  await saveBrandIdentityDraftAdmin(params.draft);
  const nowIso = new Date().toISOString();
  const publishedSlides = sanitizeHeroSlidesList(params.draft.heroSlidesDraft)?.map((slide, i) => ({
    ...slide,
    order: slide.order || i + 1,
    status: slide.active ? ('approved' as const) : slide.status,
    publishedToStore: slide.active,
  }));
  const baseSettings: Omit<StoreSettings, 'updatedAt'> = {
    brandName: params.currentSettings?.brandName || BRAND_INFO.name,
    slogan: sanitizeText(params.draft.slogan, 100) || BRAND_INFO.slogan,
    location: params.currentSettings?.location || BRAND_INFO.location,
    whatsapp: params.currentSettings?.whatsapp || BRAND_INFO.whatsappDisplay,
    contactEmail: params.currentSettings?.contactEmail || BRAND_INFO.email,
    currency: 'AOA',
    paymentMethods: params.currentSettings?.paymentMethods?.length
      ? params.currentSettings.paymentMethods
      : ['multicaixa_express', 'dinheiro_fisico'],
    storageProvider: params.currentSettings?.storageProvider || 'local_server',
    logoVariant: params.draft.logoVariant,
    businessHours:
      params.currentSettings?.businessHours || 'Segunda a Sábado · 08h30 às 18h00',
    paymentInstructions:
      params.currentSettings?.paymentInstructions ||
      'Multicaixa Express após confirmação pelo WhatsApp ou dinheiro físico no ato da entrega.',
    lowStockThreshold: params.currentSettings?.lowStockThreshold ?? 5,
    deliveryZones: params.currentSettings?.deliveryZones?.length
      ? params.currentSettings.deliveryZones
      : DELIVERY_ZONES.map((z) => ({ ...z, active: true })),
    publishedHeroDesktopUrl: params.draft.heroBannerDesktopUrl,
    publishedHeroMobileUrl: params.draft.heroBannerMobileUrl,
    publishedPromoBannerUrl: params.draft.promoBannerUrl,
    publishedPrimaryColor: params.draft.primaryColor,
    publishedAccentColor: params.draft.accentColor,
    publishedIdentityUpdatedAt: nowIso,
    publishedHeroSlides: publishedSlides ?? params.currentSettings?.publishedHeroSlides,
  };
  await saveStoreSettings(baseSettings);
  return baseSettings;
}

export async function fetchAdminMarkersAdmin(): Promise<AdminMarkerRecord[]> {
  const path = 'admins';
  try {
    const q = query(collection(db, path), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AdminMarkerRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchStudioQuotaSettingsAdmin(): Promise<StudioQuotaSettings> {
  const path = 'studioConfig/settings';
  try {
    const snap = await getDoc(doc(db, 'studioConfig', 'settings'));
    if (!snap.exists()) {
      return {
        monthlyLimit: 60,
        allowPaidProviders: false,
        maxImageUploadMb: 5,
      };
    }
    const data = snap.data() as Partial<StudioQuotaSettings>;
    return {
      monthlyLimit: Math.max(1, Math.min(5000, Number(data.monthlyLimit) || 60)),
      allowPaidProviders: Boolean(data.allowPaidProviders),
      maxImageUploadMb: Math.max(1, Math.min(10, Number(data.maxImageUploadMb) || 5)),
      updatedByEmail: data.updatedByEmail,
      updatedAt: data.updatedAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveStudioQuotaSettingsAdmin(
  settings: Pick<StudioQuotaSettings, 'monthlyLimit' | 'allowPaidProviders' | 'maxImageUploadMb'>,
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.email) {
    throw new Error('Autenticação administrativa necessária.');
  }
  const path = 'studioConfig/settings';
  try {
    await setDoc(doc(db, 'studioConfig', 'settings'), {
      id: 'settings',
      monthlyLimit: Math.max(1, Math.min(5000, Math.round(settings.monthlyLimit))),
      allowPaidProviders: Boolean(settings.allowPaidProviders),
      maxImageUploadMb: Math.max(1, Math.min(10, Math.round(settings.maxImageUploadMb))),
      updatedByEmail: sanitizeText(currentUser.email, 160),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchAiUsageLogsAdmin(): Promise<AiUsageLog[]> {
  const path = 'aiUsageLogs';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AiUsageLog, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

