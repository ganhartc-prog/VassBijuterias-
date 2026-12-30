import { GEMINI_TEXT_PRIMARY_MODEL } from './aiProviders/geminiAdapter.ts';
import {
  analyzeJewelryWithFallback,
  editImageWithFallbackChain,
  generateMarketingCopyWithFallback,
} from './aiProviders/orchestrator.ts';
import {
  enforceStudioQuotaGate,
  findAdapter,
  getStudioQuotaConfig,
  listStudioCapabilitiesSafe,
  parseValidatedImageDataUrl,
  writeAiUsageLogRest,
} from './aiProviders/registry.ts';
import {
  ProviderExecutionError,
  redactSensitiveErrorMessage,
  resolveAdapterCapability,
  sanitizeProductAnalysis,
} from './aiProviders/types.ts';
import {
  commitFirestoreTransaction,
  formatSafeErrorDetail,
  fromFirestoreDoc,
  getFirestoreDbBase,
  getFirestoreDocRest,
  listFirestoreCollectionRest,
  loadFirebaseAppletConfig,
  toFirestoreFields,
  withResourceLocks,
  type FirestoreWriteOp,
} from './firestoreRest.ts';
import { generateBoutiqueCampaignImage } from './geminiMarketing.ts';
import {
  getAdminRecordByEmail,
  isAuthorizedAdminEmail,
  isAuthorizedAdminUidForEmail,
} from '../config/admins.ts';
import type { ImageProviderId } from '../types/index.ts';

export const STOCK_DEDUCTING_STATUSES = new Set([
  'pagamento_confirmado',
  'em_preparacao',
  'em_entrega',
  'concluida',
]);

export const VALID_ORDER_STATUSES = new Set([
  'nova',
  'aguardando_confirmacao',
  'aguardando_pagamento',
  'pagamento_confirmado',
  'em_preparacao',
  'em_entrega',
  'concluida',
  'cancelada',
]);

export const DEFAULT_DELIVERY_ZONES: Record<string, { label: string; feeAoa: number }> = {
  levantamento_caala: { label: 'Levantamento na Caála', feeAoa: 0 },
  entrega_caala: { label: 'Entrega Local (Caála)', feeAoa: 500 },
  entrega_huambo: { label: 'Cidade do Huambo', feeAoa: 1500 },
  combinar_whatsapp: { label: 'Outra localização (A combinar)', feeAoa: 0 },
};

export interface VerifiedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  idToken: string;
}

export interface AdminCheckResult {
  authorized: boolean;
  code: 'authorized' | 'unauthenticated' | 'email_unverified' | 'forbidden_admin';
  role?: string;
  label?: string;
}

export interface ApiActionResult<T = unknown> {
  status: number;
  data: T;
}

const STATIC_ALLOWED_CORS_ORIGINS = new Set([
  'http://localhost:3000',
  'http://127.0.0.1:3000',
]);

export function resolveAllowedCorsOrigin(
  requestOrigin: string | null | undefined,
  extraAllowedUrls?: string | Array<string | null | undefined> | null,
  requestUrl?: string | null,
): string | null {
  if (!requestOrigin) return null;
  const trimmed = requestOrigin.trim();
  if (STATIC_ALLOWED_CORS_ORIGINS.has(trimmed)) {
    return trimmed;
  }

  if (requestUrl) {
    try {
      const reqUrlObj = new URL(requestUrl);
      if (trimmed === reqUrlObj.origin) {
        return trimmed;
      }
      const workerHostMatch = reqUrlObj.hostname.match(
        /^(?:[a-z0-9-]+-)?(?:vassbijuterias|vass-acessorios)(?:-admin)?\.([a-z0-9-]+)\.workers\.dev$/i,
      );
      if (workerHostMatch) {
        const accountSubdomain = workerHostMatch[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const siblingWorkerPattern = new RegExp(
          `^https:\\/\\/(?:[a-z0-9-]+-)?(?:vassbijuterias|vass-acessorios)(?:-admin)?\\.${accountSubdomain}\\.workers\\.dev$`,
          'i',
        );
        if (siblingWorkerPattern.test(trimmed)) {
          return trimmed;
        }
      }
    } catch {
      // Ignore malformed request URL
    }
  }

  const candidateList = Array.isArray(extraAllowedUrls)
    ? extraAllowedUrls
    : extraAllowedUrls
      ? [extraAllowedUrls]
      : [];

  for (const rawExtra of candidateList) {
    if (typeof rawExtra === 'string' && /^https?:\/\//i.test(rawExtra.trim())) {
      try {
        const normalizedExtra = new URL(rawExtra.trim()).origin;
        if (trimmed === normalizedExtra) {
          return trimmed;
        }
      } catch {
        // Ignore malformed URL
      }
    }
  }

  return null;
}

export function sanitize(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function isValidEntityId(input: unknown): input is string {
  return typeof input === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(input.trim());
}

export interface ValidatedCheckoutPayload {
  customerName: string;
  customerPhone: string;
  province: string;
  municipality: string;
  neighborhood: string;
  city: string;
  deliveryAddress: string;
  notes: string;
  paymentMethod: 'multicaixa_express' | 'dinheiro_fisico';
  deliveryZoneId: string;
  requestedItems: Array<{ productId: string; quantity: number }>;
}

export function aggregateAndValidateCheckoutPayload(
  rawBody: unknown,
): { ok: true; data: ValidatedCheckoutPayload } | { ok: false; error: string } {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { ok: false, error: 'Dados da encomenda inválidos.' };
  }
  const body = rawBody as Record<string, unknown>;

  const customerName = sanitize(body.customerName, 80);
  const customerPhone = sanitize(body.customerPhone, 30);
  const province = sanitize(body.province || 'Huambo', 60);
  const municipality = sanitize(body.municipality || 'Caála', 60);
  const neighborhood = sanitize(body.neighborhood || body.deliveryAddress || '', 120);
  const city = sanitize(body.city || `${municipality}, ${province}`, 80);
  const deliveryAddress = sanitize(body.deliveryAddress || neighborhood, 200);
  const notes = sanitize(body.notes ?? '', 300);

  if (
    body.paymentMethod !== undefined &&
    body.paymentMethod !== 'multicaixa_express' &&
    body.paymentMethod !== 'dinheiro_fisico'
  ) {
    return {
      ok: false,
      error: 'Método de pagamento inválido. Utilize Multicaixa Express ou Dinheiro Físico.',
    };
  }
  const paymentMethod: 'multicaixa_express' | 'dinheiro_fisico' =
    body.paymentMethod === 'dinheiro_fisico' ? 'dinheiro_fisico' : 'multicaixa_express';

  const deliveryZoneRaw = body.deliveryZoneId ?? 'levantamento_caala';
  if (!isValidEntityId(deliveryZoneRaw)) {
    return { ok: false, error: 'Zona de entrega inválida.' };
  }
  const deliveryZoneId = deliveryZoneRaw.trim();

  if (!customerName || !customerPhone || !province || !municipality || !deliveryAddress) {
    return {
      ok: false,
      error: 'Preencha nome, telefone, província, município e bairro/localização.',
    };
  }

  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0 || rawItems.length > 40) {
    return { ok: false, error: 'O carrinho deve conter entre 1 e 20 peças.' };
  }

  const aggregated = new Map<string, number>();
  let totalUnits = 0;

  for (const rawItem of rawItems) {
    if (!rawItem || typeof rawItem !== 'object') {
      return { ok: false, error: 'Item inválido na encomenda.' };
    }
    const itemObj = rawItem as { productId?: unknown; quantity?: unknown };
    if (!isValidEntityId(itemObj.productId)) {
      return { ok: false, error: 'Identificador de produto inválido na encomenda.' };
    }
    const pid = itemObj.productId.trim();
    const rawQty = Number(itemObj.quantity);
    if (!Number.isFinite(rawQty) || !Number.isInteger(rawQty) || rawQty < 1 || rawQty > 20) {
      return { ok: false, error: 'Quantidade inválida na encomenda.' };
    }

    const nextQty = (aggregated.get(pid) ?? 0) + rawQty;
    if (nextQty > 20) {
      return {
        ok: false,
        error: 'O limite máximo é de 20 unidades por peça em cada encomenda.',
      };
    }
    totalUnits += rawQty;
    aggregated.set(pid, nextQty);
  }

  if (aggregated.size === 0 || aggregated.size > 20 || totalUnits > 100) {
    return { ok: false, error: 'Quantidade total de peças excede o permitido por encomenda.' };
  }

  return {
    ok: true,
    data: {
      customerName,
      customerPhone,
      province,
      municipality,
      neighborhood,
      city,
      deliveryAddress,
      notes,
      paymentMethod,
      deliveryZoneId,
      requestedItems: Array.from(aggregated.entries()).map(([productId, quantity]) => ({
        productId,
        quantity,
      })),
    },
  };
}

export async function verifyFirebaseBearerTokenFromHeader(
  authHeader: string | null | undefined,
): Promise<VerifiedUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 4096) {
    return null;
  }

  const fbConfig = loadFirebaseAppletConfig();
  const lookupRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
      signal: AbortSignal.timeout(8000),
    },
  );

  if (!lookupRes.ok) {
    return null;
  }

  const data = (await lookupRes.json()) as {
    users?: Array<{
      localId?: string;
      email?: string;
      emailVerified?: boolean;
      disabled?: boolean;
    }>;
  };
  const user = data.users?.[0];
  if (!user?.localId || !user.email || user.disabled === true) {
    return null;
  }
  return {
    uid: user.localId,
    email: user.email.toLowerCase(),
    emailVerified: Boolean(user.emailVerified),
    idToken,
  };
}

export async function checkIsAdminUser(user: VerifiedUser | null): Promise<AdminCheckResult> {
  if (!user) {
    return { authorized: false, code: 'unauthenticated' };
  }

  const adminEntry = getAdminRecordByEmail(user.email);
  const uidAllowlisted = isAuthorizedAdminUidForEmail(user.uid, user.email);

  if (!user.emailVerified && !uidAllowlisted) {
    return { authorized: false, code: 'email_unverified' };
  }

  if (adminEntry && (user.emailVerified || uidAllowlisted)) {
    return {
      authorized: true,
      code: 'authorized',
      role: adminEntry.role,
      label: adminEntry.label,
    };
  }

  // Documento Firestore /admins/{uid} só é aceite se estiver ativo e corresponder ao registo autorizado
  try {
    const adminDoc = await getFirestoreDocRest(`admins/${user.uid}`, user.idToken);
    if (adminDoc) {
      const parsed = fromFirestoreDoc<{ email?: string; active?: boolean; role?: string }>(
        adminDoc,
      );
      if (
        parsed.active === true &&
        typeof parsed.email === 'string' &&
        parsed.email.toLowerCase() === user.email &&
        isAuthorizedAdminEmail(parsed.email)
      ) {
        return {
          authorized: true,
          code: 'authorized',
          role: parsed.role || 'admin',
        };
      }
    }
  } catch {
    // Recusar em caso de falha ou falta de permissões
  }

  return { authorized: false, code: 'forbidden_admin' };
}

export async function authenticateVerifiedUserFromHeader(
  authHeader: string | null | undefined,
): Promise<
  | { ok: true; user: VerifiedUser }
  | { ok: false; status: 401; error: string }
> {
  try {
    const user = await verifyFirebaseBearerTokenFromHeader(authHeader);
    if (!user || !user.emailVerified) {
      return {
        ok: false,
        status: 401,
        error: 'É necessário iniciar sessão com um email verificado.',
      };
    }
    return { ok: true, user };
  } catch {
    return {
      ok: false,
      status: 401,
      error: 'Sessão inválida ou expirada.',
    };
  }
}

export async function authenticateAdminUserFromHeader(
  authHeader: string | null | undefined,
): Promise<
  | { ok: true; user: VerifiedUser; role: string; label: string }
  | { ok: false; status: 401 | 403; error: string; code: string }
> {
  try {
    const user = await verifyFirebaseBearerTokenFromHeader(authHeader);
    if (!user) {
      return {
        ok: false,
        status: 401,
        error: 'Autenticação administrativa necessária.',
        code: 'unauthenticated',
      };
    }

    const adminStatus = await checkIsAdminUser(user);
    if (!adminStatus.authorized) {
      const errorMsg =
        adminStatus.code === 'email_unverified'
          ? 'O endereço de email ainda não foi verificado no Firebase Authentication.'
          : 'Acesso restrito à administração autorizada da VASS-ACESSÓRIOS.';
      return {
        ok: false,
        status: 403,
        error: errorMsg,
        code: adminStatus.code,
      };
    }

    return {
      ok: true,
      user,
      role: adminStatus.role || 'admin',
      label: adminStatus.label || 'Administração',
    };
  } catch {
    return {
      ok: false,
      status: 401,
      error: 'Sessão inválida ou expirada.',
      code: 'unauthenticated',
    };
  }
}

export function handleHealth(): ApiActionResult {
  return {
    status: 200,
    data: {
      status: 'ok',
      brand: 'VASS-ACESSÓRIOS',
      location: 'Caála, Huambo, Angola',
      currency: 'AOA',
    },
  };
}

export function handleAdminSession(
  user: VerifiedUser,
  adminRole = 'admin',
  adminLabel = 'Administração',
): ApiActionResult {
  return {
    status: 200,
    data: {
      authorized: true,
      code: 'authorized',
      uid: user.uid,
      email: user.email,
      emailVerified: user.emailVerified,
      role: adminRole,
      label: adminLabel,
    },
  };
}

export async function handleOrdersCheckout(
  user: VerifiedUser,
  rawBody: unknown,
): Promise<ApiActionResult> {
  const validation = aggregateAndValidateCheckoutPayload(rawBody);
  if (!validation.ok) {
    return { status: 400, data: { error: validation.error } };
  }

  const {
    customerName,
    customerPhone,
    province,
    municipality,
    neighborhood,
    city,
    deliveryAddress,
    notes,
    paymentMethod: requestedPaymentMethod,
    deliveryZoneId,
    requestedItems,
  } = validation.data;

  const lockKeys = [
    'counter:orders',
    ...requestedItems.map((i) => `product:${i.productId}`),
  ];

  try {
    const result = await withResourceLocks(lockKeys, async () => {
      const { dbPath } = getFirestoreDbBase();
      let deliveryOption = DEFAULT_DELIVERY_ZONES.levantamento_caala.label;
      let deliveryFeeAoa = 0;
      const paymentMethod: 'multicaixa_express' | 'dinheiro_fisico' = requestedPaymentMethod;
      let whatsappPhone = '+244 944 002 965';
      let paymentInstructions =
        'Multicaixa Express após confirmação pelo WhatsApp ou dinheiro físico no ato da entrega.';

      const settingsDoc = await getFirestoreDocRest('storeSettings/general', user.idToken);
        if (settingsDoc) {
          const settings = fromFirestoreDoc<{
            whatsapp?: string;
            paymentMethods?: string[];
            paymentInstructions?: string;
            deliveryZones?: Array<{ id: string; label: string; feeAoa: number; active?: boolean }>;
          }>(settingsDoc);

          if (settings.whatsapp) {
            whatsappPhone = sanitize(settings.whatsapp, 30);
          }
          if (settings.paymentInstructions) {
            paymentInstructions = sanitize(settings.paymentInstructions, 300);
          }
          if (
            Array.isArray(settings.paymentMethods) &&
            settings.paymentMethods.length > 0 &&
            !settings.paymentMethods.includes(requestedPaymentMethod)
          ) {
            const err = new Error(
              'Método de pagamento selecionado encontra-se temporariamente indisponível.',
            ) as Error & { httpStatus?: number };
            err.httpStatus = 400;
            throw err;
          }

          if (Array.isArray(settings.deliveryZones) && settings.deliveryZones.length > 0) {
            const configuredZone = settings.deliveryZones.find((z) => z.id === deliveryZoneId);
            if (configuredZone) {
              if (configuredZone.active === false) {
                const err = new Error(
                  'A zona de entrega selecionada encontra-se desativada.',
                ) as Error & { httpStatus?: number };
                err.httpStatus = 400;
                throw err;
              }
              deliveryOption = sanitize(configuredZone.label, 80);
              deliveryFeeAoa = Math.max(0, Math.round(Number(configuredZone.feeAoa) || 0));
            } else if (DEFAULT_DELIVERY_ZONES[deliveryZoneId]) {
              deliveryOption = DEFAULT_DELIVERY_ZONES[deliveryZoneId].label;
              deliveryFeeAoa = DEFAULT_DELIVERY_ZONES[deliveryZoneId].feeAoa;
            } else {
              const err = new Error('Zona de entrega inválida.') as Error & { httpStatus?: number };
              err.httpStatus = 400;
              throw err;
            }
          } else if (DEFAULT_DELIVERY_ZONES[deliveryZoneId]) {
            deliveryOption = DEFAULT_DELIVERY_ZONES[deliveryZoneId].label;
            deliveryFeeAoa = DEFAULT_DELIVERY_ZONES[deliveryZoneId].feeAoa;
          } else {
            const err = new Error('Zona de entrega inválida.') as Error & { httpStatus?: number };
            err.httpStatus = 400;
            throw err;
          }
        } else if (DEFAULT_DELIVERY_ZONES[deliveryZoneId]) {
          deliveryOption = DEFAULT_DELIVERY_ZONES[deliveryZoneId].label;
          deliveryFeeAoa = DEFAULT_DELIVERY_ZONES[deliveryZoneId].feeAoa;
        } else {
          const err = new Error('Zona de entrega inválida.') as Error & { httpStatus?: number };
          err.httpStatus = 400;
          throw err;
        }

        const year = new Date().getFullYear();
        const counterId = `orders_${year}`;
        const counterDoc = await getFirestoreDocRest(`counters/${counterId}`, user.idToken);
        let nextSeq = 1;
        const counterWrites: FirestoreWriteOp[] = [];

        if (counterDoc) {
          const counterData = fromFirestoreDoc<{ lastSeq?: number }>(counterDoc);
          nextSeq = Math.max(1, Math.round(Number(counterData.lastSeq) || 0) + 1);
          counterWrites.push({
            update: {
              name: counterDoc.name,
              fields: toFirestoreFields({ lastSeq: nextSeq }),
            },
            updateMask: { fieldPaths: ['lastSeq'] },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
            currentDocument: { updateTime: counterDoc.updateTime },
          });
        } else {
          counterWrites.push({
            update: {
              name: `${dbPath}/documents/counters/${counterId}`,
              fields: toFirestoreFields({
                id: counterId,
                year,
                lastSeq: 1,
              }),
            },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
            currentDocument: { exists: false },
          });
        }

        let subtotalAoa = 0;
        let itemCount = 0;
        const resolvedLines: Array<{
          productId: string;
          productName: string;
          unitPriceAoa: number;
          quantity: number;
          subtotalAoa: number;
          imageUrl: string;
        }> = [];

        for (const reqItem of requestedItems) {
          const prodDoc = await getFirestoreDocRest(
            `products/${reqItem.productId}`,
            user.idToken,
          );
          if (!prodDoc) {
            const err = new Error(
              `A peça "${reqItem.productId}" já não se encontra disponível no catálogo.`,
            ) as Error & { httpStatus?: number };
            err.httpStatus = 409;
            throw err;
          }

          const prod = fromFirestoreDoc<{
            name: string;
            priceAoa: number;
            stock: number;
            active: boolean;
            imageUrl: string;
          }>(prodDoc);

          if (!prod.active || prod.stock <= 0 || reqItem.quantity > prod.stock) {
            const err = new Error(
              `Stock insuficiente para "${prod.name}". Disponível: ${Math.max(0, prod.stock)}.`,
            ) as Error & { httpStatus?: number };
            err.httpStatus = 409;
            throw err;
          }

          const unitPrice = Math.max(0, Math.round(Number(prod.priceAoa) || 0));
          const lineSubtotal = unitPrice * reqItem.quantity;
          subtotalAoa += lineSubtotal;
          itemCount += reqItem.quantity;
          resolvedLines.push({
            productId: reqItem.productId,
            productName: sanitize(prod.name, 100),
            unitPriceAoa: unitPrice,
            quantity: reqItem.quantity,
            subtotalAoa: lineSubtotal,
            imageUrl: sanitize(
              prod.imageUrl || '/src/assets/images/editorial_earrings_pedestal_1796783098596.jpg',
              500,
            ),
          });
        }

        const orderNumber = `VASS-${year}-${String(nextSeq).padStart(5, '0')}`;
        const orderId = `vass_${year}_${String(nextSeq).padStart(5, '0')}_${Math.random().toString(36).slice(2, 6)}`;
        const totalAoa = subtotalAoa + deliveryFeeAoa;
        const initialStatus = 'aguardando_confirmacao';

        const writes: FirestoreWriteOp[] = [
          ...counterWrites,
          {
            update: {
              name: `${dbPath}/documents/orders/${orderId}`,
              fields: toFirestoreFields({
                id: orderId,
                orderNumber,
                userId: user.uid,
                customerName,
                customerEmail: sanitize(user.email, 160),
                customerPhone,
                province,
                municipality,
                neighborhood: neighborhood || deliveryAddress,
                city,
                deliveryAddress,
                paymentMethod,
                status: initialStatus,
                itemCount,
                subtotalAoa,
                deliveryFeeAoa,
                deliveryOption,
                totalAoa,
                stockDeducted: false,
                notes,
              }),
            },
            updateTransforms: [
              { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
              { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
            ],
            currentDocument: { exists: false },
          },
        ];

        resolvedLines.forEach((line, idx) => {
          const itemId = `item_${idx + 1}_${line.productId.slice(0, 32)}`;
          writes.push({
            update: {
              name: `${dbPath}/documents/orders/${orderId}/items/${itemId}`,
              fields: toFirestoreFields({
                id: itemId,
                userId: user.uid,
                productId: line.productId,
                productName: line.productName,
                unitPriceAoa: line.unitPriceAoa,
                quantity: line.quantity,
                subtotalAoa: line.subtotalAoa,
                imageUrl: line.imageUrl,
              }),
            },
            updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
            currentDocument: { exists: false },
          });
        });

        const histId = `hist_${Date.now()}_init`;
        writes.push({
          update: {
            name: `${dbPath}/documents/orders/${orderId}/history/${histId}`,
            fields: toFirestoreFields({
              id: histId,
              orderId,
              userId: user.uid,
              fromStatus: '',
              toStatus: initialStatus,
              note:
                paymentMethod === 'multicaixa_express'
                  ? 'Encomenda registada (Multicaixa Express — aguarda confirmação de disponibilidade e verificação manual do comprovativo).'
                  : 'Encomenda registada (Dinheiro físico — aguarda confirmação da disponibilidade pela proprietária).',
              changedByUid: user.uid,
              changedByEmail: sanitize(user.email, 160),
            }),
          },
          updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
          currentDocument: { exists: false },
        });

      await commitFirestoreTransaction(writes, user.idToken);
      return {
        orderId,
        orderNumber,
        status: initialStatus,
        subtotalAoa,
        deliveryFeeAoa,
        deliveryOption,
        totalAoa,
        customerName,
        customerPhone,
        locationLabel: `${neighborhood || deliveryAddress}, ${municipality}, ${province}`,
        paymentMethod,
        notes,
        whatsappPhone,
        paymentInstructions,
        lines: resolvedLines.map((l) => ({
          productId: l.productId,
          name: l.productName,
          quantity: l.quantity,
          unitPriceAoa: l.unitPriceAoa,
          lineTotalAoa: l.subtotalAoa,
        })),
      };
    });

    return { status: 200, data: result };
  } catch (error) {
    const err = error as Error & { httpStatus?: number; statusCode?: number };
    const status = err.httpStatus || (err.statusCode === 403 ? 403 : 400);
    return {
      status,
      data: { error: err.message || 'Não foi possível concluir a encomenda.' },
    };
  }
}

export async function handleAdminStockMovement(
  user: VerifiedUser,
  rawBody: unknown,
): Promise<ApiActionResult> {
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as {
    productId?: unknown;
    type?: unknown;
    quantity?: unknown;
    reason?: unknown;
  };

  if (!isValidEntityId(body.productId)) {
    return { status: 400, data: { error: 'Identificador de produto inválido.' } };
  }
  const productId = body.productId.trim();
  const type =
    body.type === 'entrada' || body.type === 'saida' || body.type === 'ajuste'
      ? body.type
      : null;
  const quantity = Math.round(Number(body.quantity));
  const reason = sanitize(body.reason, 240);

  if (
    !productId ||
    !type ||
    !Number.isFinite(quantity) ||
    quantity < 0 ||
    quantity > 100000 ||
    !reason
  ) {
    return { status: 400, data: { error: 'Parâmetros de movimentação de stock inválidos.' } };
  }
  if ((type === 'entrada' || type === 'saida') && quantity <= 0) {
    return {
      status: 400,
      data: { error: 'A quantidade de entrada ou saída deve ser maior que zero.' },
    };
  }

  try {
    const result = await withResourceLocks([`product:${productId}`], async () => {
      const { dbPath } = getFirestoreDbBase();
      const prodDoc = await getFirestoreDocRest(`products/${productId}`, user.idToken);
        if (!prodDoc) {
          const err = new Error('Produto não encontrado.') as Error & { httpStatus?: number };
          err.httpStatus = 404;
          throw err;
        }

        const prod = fromFirestoreDoc<{
          name: string;
          sku?: string;
          stock: number;
        }>(prodDoc);

        const previousStock = Math.max(0, Math.round(Number(prod.stock) || 0));
        let newStock = previousStock;
        if (type === 'entrada') {
          newStock = previousStock + quantity;
        } else if (type === 'saida') {
          if (quantity > previousStock) {
            const err = new Error(
              `Saída recusada: stock atual (${previousStock}) inferior à quantidade solicitada (${quantity}).`,
            ) as Error & { httpStatus?: number };
            err.httpStatus = 409;
            throw err;
          }
          newStock = previousStock - quantity;
        } else {
          newStock = quantity;
        }

        const delta = newStock - previousStock;
        const movementId = `mov_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const sku = sanitize(prod.sku || productId.toUpperCase().slice(0, 16), 40);

        const writes: FirestoreWriteOp[] = [
          {
            update: {
              name: prodDoc.name,
              fields: toFirestoreFields({ stock: newStock }),
            },
            updateMask: { fieldPaths: ['stock'] },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
            currentDocument: { updateTime: prodDoc.updateTime },
          },
          {
            update: {
              name: `${dbPath}/documents/stockMovements/${movementId}`,
              fields: toFirestoreFields({
                id: movementId,
                productId,
                productName: sanitize(prod.name, 100),
                sku,
                type,
                delta,
                previousStock,
                newStock,
                reason,
                performedByUid: user.uid,
                performedByEmail: sanitize(user.email, 160),
              }),
            },
            updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
            currentDocument: { exists: false },
          },
        ];

      await commitFirestoreTransaction(writes, user.idToken);
      return { movementId, productId, previousStock, newStock, delta };
    });

    return { status: 200, data: result };
  } catch (error) {
    const err = error as Error & { httpStatus?: number; statusCode?: number };
    const status = err.httpStatus || (err.statusCode === 403 ? 403 : 400);
    return { status, data: { error: err.message || 'Erro ao movimentar stock.' } };
  }
}

export async function handleAdminOrdersTransition(
  user: VerifiedUser,
  rawBody: unknown,
): Promise<ApiActionResult> {
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as {
    orderId?: unknown;
    toStatus?: unknown;
    note?: unknown;
  };

  if (!isValidEntityId(body.orderId)) {
    return { status: 400, data: { error: 'Identificador de encomenda inválido.' } };
  }
  const orderId = body.orderId.trim();
  const toStatus = sanitize(body.toStatus, 40);
  const note = sanitize(body.note ?? '', 240);

  if (!orderId || !VALID_ORDER_STATUSES.has(toStatus)) {
    return { status: 400, data: { error: 'Encomenda ou estado de destino inválido.' } };
  }

  try {
    const result = await withResourceLocks([`order:${orderId}`], async () => {
      const { dbPath } = getFirestoreDbBase();
      const orderDoc = await getFirestoreDocRest(`orders/${orderId}`, user.idToken);
      if (!orderDoc) {
        const err = new Error('Encomenda não encontrada.') as Error & { httpStatus?: number };
        err.httpStatus = 404;
        throw err;
      }

      const order = fromFirestoreDoc<{
        id: string;
        orderNumber: string;
        userId: string;
        status: string;
        stockDeducted?: boolean;
      }>(orderDoc);

      const itemDocs = await listFirestoreCollectionRest(
        `orders/${orderId}/items`,
        user.idToken,
      );
      const items = itemDocs.map((d) =>
        fromFirestoreDoc<{ productId: string; productName: string; quantity: number }>(d),
      );

      const currentlyDeducted = Boolean(order.stockDeducted);
      const shouldDeduct = !currentlyDeducted && STOCK_DEDUCTING_STATUSES.has(toStatus);
      const shouldRestore = currentlyDeducted && toStatus === 'cancelada';

      let nextStockDeducted = currentlyDeducted;
      const writes: FirestoreWriteOp[] = [];

      if (shouldDeduct && items.length > 0) {
        for (const item of items) {
          const prodDoc = await getFirestoreDocRest(
            `products/${item.productId}`,
            user.idToken,
          );
            if (!prodDoc) continue;
            const prod = fromFirestoreDoc<{
              name: string;
              sku?: string;
              stock: number;
              salesCount?: number;
            }>(prodDoc);

            const prevStock = Math.max(0, Math.round(Number(prod.stock) || 0));
            if (prevStock < item.quantity) {
              const err = new Error(
                `Stock insuficiente para "${prod.name}" (pedido: ${item.quantity}, disponível: ${prevStock}).`,
              ) as Error & { httpStatus?: number };
              err.httpStatus = 409;
              throw err;
            }

            const newStock = prevStock - item.quantity;
            const newSalesCount =
              Math.max(0, Math.round(Number(prod.salesCount) || 0)) + item.quantity;
            const movId = `mov_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

            writes.push({
              update: {
                name: prodDoc.name,
                fields: toFirestoreFields({
                  stock: newStock,
                  salesCount: newSalesCount,
                }),
              },
              updateMask: { fieldPaths: ['stock', 'salesCount'] },
              updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
              currentDocument: { updateTime: prodDoc.updateTime },
            });

            writes.push({
              update: {
                name: `${dbPath}/documents/stockMovements/${movId}`,
                fields: toFirestoreFields({
                  id: movId,
                  productId: item.productId,
                  productName: sanitize(prod.name, 100),
                  sku: sanitize(prod.sku || item.productId.toUpperCase().slice(0, 16), 40),
                  type: 'venda',
                  delta: -item.quantity,
                  previousStock: prevStock,
                  newStock,
                  reason: `Saída automática por confirmação da encomenda ${order.orderNumber}`,
                  referenceOrderNumber: sanitize(order.orderNumber, 24),
                  performedByUid: user.uid,
                  performedByEmail: sanitize(user.email, 160),
                }),
              },
              updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
              currentDocument: { exists: false },
            });
          }
          nextStockDeducted = true;
      } else if (shouldRestore && items.length > 0) {
        for (const item of items) {
          const prodDoc = await getFirestoreDocRest(
            `products/${item.productId}`,
            user.idToken,
          );
            if (!prodDoc) continue;
            const prod = fromFirestoreDoc<{
              name: string;
              sku?: string;
              stock: number;
              salesCount?: number;
            }>(prodDoc);

            const prevStock = Math.max(0, Math.round(Number(prod.stock) || 0));
            const newStock = prevStock + item.quantity;
            const newSalesCount = Math.max(
              0,
              Math.round(Number(prod.salesCount) || 0) - item.quantity,
            );
            const movId = `mov_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

            writes.push({
              update: {
                name: prodDoc.name,
                fields: toFirestoreFields({
                  stock: newStock,
                  salesCount: newSalesCount,
                }),
              },
              updateMask: { fieldPaths: ['stock', 'salesCount'] },
              updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
              currentDocument: { updateTime: prodDoc.updateTime },
            });

            writes.push({
              update: {
                name: `${dbPath}/documents/stockMovements/${movId}`,
                fields: toFirestoreFields({
                  id: movId,
                  productId: item.productId,
                  productName: sanitize(prod.name, 100),
                  sku: sanitize(prod.sku || item.productId.toUpperCase().slice(0, 16), 40),
                  type: 'estorno',
                  delta: item.quantity,
                  previousStock: prevStock,
                  newStock,
                  reason: `Reposição automática por cancelamento da encomenda ${order.orderNumber}`,
                  referenceOrderNumber: sanitize(order.orderNumber, 24),
                  performedByUid: user.uid,
                  performedByEmail: sanitize(user.email, 160),
                }),
              },
              updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
              currentDocument: { exists: false },
            });
          }
          nextStockDeducted = false;
        }

        const histId = `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        writes.push({
          update: {
            name: orderDoc.name,
            fields: toFirestoreFields({
              status: toStatus,
              stockDeducted: nextStockDeducted,
            }),
          },
          updateMask: { fieldPaths: ['status', 'stockDeducted'] },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
          currentDocument: { updateTime: orderDoc.updateTime },
        });

        writes.push({
          update: {
            name: `${dbPath}/documents/orders/${orderId}/history/${histId}`,
            fields: toFirestoreFields({
              id: histId,
              orderId,
              userId: order.userId,
              fromStatus: sanitize(order.status, 40),
              toStatus,
              note: note || `Estado atualizado para "${toStatus}" pela administração.`,
              changedByUid: user.uid,
              changedByEmail: sanitize(user.email, 160),
            }),
          },
          updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
          currentDocument: { exists: false },
        });

      await commitFirestoreTransaction(writes, user.idToken);
      return {
        orderId,
        fromStatus: order.status,
        toStatus,
        stockDeducted: nextStockDeducted,
      };
    });

    return { status: 200, data: result };
  } catch (error) {
    const err = error as Error & { httpStatus?: number; statusCode?: number };
    const status = err.httpStatus || (err.statusCode === 403 ? 403 : 400);
    return { status, data: { error: err.message || 'Erro ao atualizar estado da encomenda.' } };
  }
}

export async function handleMarketingGenerateCopy(
  user: VerifiedUser,
  rawBody: unknown,
): Promise<ApiActionResult> {
  const startedAt = Date.now();
  try {
    const { productName, categoryName, priceAoaFormatted, tone } = (
      rawBody && typeof rawBody === 'object' ? rawBody : {}
    ) as {
      productName?: unknown;
      categoryName?: unknown;
      priceAoaFormatted?: unknown;
      tone?: unknown;
    };
    if (
      typeof productName !== 'string' ||
      typeof categoryName !== 'string' ||
      typeof priceAoaFormatted !== 'string'
    ) {
      return { status: 400, data: { error: 'Dados do produto incompletos.' } };
    }

    const gate = await enforceStudioQuotaGate({
      idToken: user.idToken,
      providerId: 'gemini',
      modelId: GEMINI_TEXT_PRIMARY_MODEL,
      phase: 'copy',
      pricingMode: 'free_quota_limited',
      performedByUid: user.uid,
      performedByEmail: user.email,
      startedAt,
    });
    if (!gate.allowed) {
      return { status: gate.status ?? 429, data: { error: gate.error } };
    }

    const safePrice =
      !priceAoaFormatted.trim() || /^0(?:[.,]0+)?\s*(?:kz|aoa)?$/i.test(priceAoaFormatted.trim())
        ? 'Preço sob confirmação'
        : priceAoaFormatted.slice(0, 40);

    const copy = await generateMarketingCopyWithFallback(
      {
        productName: productName.slice(0, 100),
        categoryName: categoryName.slice(0, 60),
        priceAoaFormatted: safePrice,
        tone: typeof tone === 'string' ? tone.slice(0, 80) : 'Editorial luxuoso',
      },
      {
        idToken: user.idToken,
        performedByUid: user.uid,
        performedByEmail: user.email,
      },
    );

    await writeAiUsageLogRest({
      idToken: user.idToken,
      providerId: copy.providerId,
      modelId: copy.modelUsed ?? GEMINI_TEXT_PRIMARY_MODEL,
      phase: 'copy',
      status: 'success',
      durationMs: Date.now() - startedAt,
      pricingMode: 'free_quota_limited',
      note: `Copy gerada via ${copy.providerId} para "${productName.slice(0, 60)}" (${safePrice}).`,
      performedByUid: user.uid,
      performedByEmail: user.email,
    });

    return {
      status: 200,
      data: {
        headline: copy.headline,
        caption: copy.caption,
        cta: copy.cta,
        providerId: copy.providerId,
        modelId: copy.modelUsed,
      },
    };
  } catch (error) {
    const message = redactSensitiveErrorMessage(
      error instanceof Error ? error.message : 'Falha ao gerar texto editorial.',
    );
    const errProvider =
      error instanceof ProviderExecutionError ? error.providerId : 'gemini';
    const errModel =
      error instanceof ProviderExecutionError ? error.modelId : GEMINI_TEXT_PRIMARY_MODEL;
    await writeAiUsageLogRest({
      idToken: user.idToken,
      providerId: errProvider,
      modelId: errModel,
      phase: 'copy',
      status:
        error instanceof ProviderExecutionError && error.paymentRequired
          ? 'blocked_cost_control'
          : 'error',
      durationMs: Date.now() - startedAt,
      pricingMode: 'free_quota_limited',
      note: 'Erro ao gerar copy (/api/marketing/generate-copy).',
      errorMessage: message,
      performedByUid: user.uid,
      performedByEmail: user.email,
    });
    const status =
      error instanceof ProviderExecutionError && error.statusCode
        ? error.statusCode >= 500
          ? 502
          : error.statusCode
        : 502;
    return { status, data: { error: message } };
  }
}

export async function handleMarketingGenerateImage(
  user: VerifiedUser,
  rawBody: unknown,
): Promise<ApiActionResult> {
  const startedAt = Date.now();
  try {
    const { productName, categoryName, format, customPrompt } = (
      rawBody && typeof rawBody === 'object' ? rawBody : {}
    ) as {
      productName?: unknown;
      categoryName?: unknown;
      format?: unknown;
      customPrompt?: unknown;
    };
    if (typeof productName !== 'string' || typeof categoryName !== 'string') {
      return { status: 400, data: { error: 'Dados do produto inválidos.' } };
    }

    const quota = await getStudioQuotaConfig(user.idToken);
    if (!quota.allowPaidProviders) {
      await writeAiUsageLogRest({
        idToken: user.idToken,
        providerId: 'gemini',
        modelId: 'gemini-3.1-flash-lite-image',
        phase: 'edit',
        status: 'blocked_cost_control',
        durationMs: Date.now() - startedAt,
        pricingMode: 'free_quota_limited',
        note: 'Sem quota gratuita de imagem — bloqueado sem billing.',
        errorMessage: 'HTTP 429: modelo de imagem Gemini sem quota gratuita disponível.',
        performedByUid: user.uid,
        performedByEmail: user.email,
      });
      return {
        status: 429,
        data: { error: 'Sem quota gratuita de imagem — bloqueado sem billing.' },
      };
    }

    const gate = await enforceStudioQuotaGate({
      idToken: user.idToken,
      providerId: 'gemini',
      modelId: 'gemini-3.1-flash-lite-image',
      phase: 'edit',
      pricingMode: 'free_quota_limited',
      performedByUid: user.uid,
      performedByEmail: user.email,
      startedAt,
      reserveSlot: true,
    });
    if (!gate.allowed || !gate.quota) {
      return { status: gate.status ?? 429, data: { error: gate.error } };
    }

    const allowedFormats = new Set(['square_1080', 'story_1080_1920', 'landscape_1200_628']);
    const validFormat =
      typeof format === 'string' && allowedFormats.has(format)
        ? (format as 'square_1080' | 'story_1080_1920' | 'landscape_1200_628')
        : 'square_1080';

    const result = await generateBoutiqueCampaignImage({
      productName: productName.slice(0, 100),
      categoryName: categoryName.slice(0, 60),
      format: validFormat,
      customPrompt: typeof customPrompt === 'string' ? customPrompt.slice(0, 260) : undefined,
    });

    await writeAiUsageLogRest({
      idToken: user.idToken,
      providerId: 'gemini',
      modelId: 'gemini-3.1-flash-lite-image',
      phase: 'edit',
      status: 'success',
      durationMs: Date.now() - startedAt,
      pricingMode: 'free_quota_limited',
      note: `Imagem legado gerada (/api/marketing/generate-image) formato ${validFormat}.`,
      performedByUid: user.uid,
      performedByEmail: user.email,
    });

    return { status: 200, data: result };
  } catch (error) {
    const message = redactSensitiveErrorMessage(
      error instanceof Error ? error.message : 'Falha ao gerar imagem com Gemini.',
    );
    await writeAiUsageLogRest({
      idToken: user.idToken,
      providerId: 'gemini',
      modelId: 'gemini-3.1-flash-lite-image',
      phase: 'edit',
      status: 'error',
      durationMs: Date.now() - startedAt,
      pricingMode: 'free_quota_limited',
      note: 'Erro em /api/marketing/generate-image.',
      errorMessage: message,
      performedByUid: user.uid,
      performedByEmail: user.email,
    });
    const status =
      message.includes('PERMISSION_DENIED') || message.includes('RESOURCE_EXHAUSTED')
        ? 402
        : 502;
    return { status, data: { error: message } };
  }
}

export async function handleStudioProviders(
  user: VerifiedUser,
  deps?: Parameters<typeof listStudioCapabilitiesSafe>[1],
): Promise<ApiActionResult> {
  try {
    const data = await listStudioCapabilitiesSafe(user.idToken, {
      ...deps,
      performedByEmail: deps?.performedByEmail ?? user.email,
    });
    return { status: 200, data };
  } catch (error) {
    return {
      status: 500,
      data: { error: formatSafeErrorDetail(error) },
    };
  }
}

export async function handleStudioProvidersHealth(
  user: VerifiedUser,
  rawBody: unknown,
  deps?: {
    quotaDeps?: Parameters<typeof enforceStudioQuotaGate>[0]['deps'];
    writeLog?: typeof writeAiUsageLogRest;
  },
): Promise<ApiActionResult> {
  const startedAt = Date.now();
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as {
    providerId?: unknown;
    modelId?: unknown;
  };
  const providerId = sanitize(body.providerId, 40) as ImageProviderId;
  const modelId = sanitize(body.modelId, 120);
  const writeLog = deps?.writeLog ?? writeAiUsageLogRest;

  const adapter = findAdapter(providerId, modelId);
  if (!adapter) {
    return { status: 404, data: { error: 'Provider ou modelo não encontrado no registo.' } };
  }

  if (adapter.quotaBlockedReason) {
    let quota;
    try {
      quota = deps?.quotaDeps?.getQuota
        ? await deps.quotaDeps.getQuota(user.idToken)
        : await getStudioQuotaConfig(user.idToken);
    } catch (err) {
      return { status: 503, data: { error: formatSafeErrorDetail(err) } };
    }
    if (!quota.allowPaidProviders) {
      return {
        status: 200,
        data: {
          ok: false,
          providerId: adapter.providerId,
          modelId: adapter.modelId,
          configured: adapter.isConfigured(),
          statusCode: 429,
          durationMs: 0,
          message: adapter.quotaBlockedReason,
        },
      };
    }
  }

  const willCallExternalProvider = adapter.isVerifiedModel && adapter.isConfigured();
  const shouldConsumeSlot = willCallExternalProvider && adapter.healthCheckConsumesMonthlySlot !== false;

  if (shouldConsumeSlot) {
    const gate = await enforceStudioQuotaGate({
      idToken: user.idToken,
      providerId: adapter.providerId,
      modelId: adapter.modelId,
      phase: 'health_check',
      pricingMode: adapter.pricingMode,
      performedByUid: user.uid,
      performedByEmail: user.email,
      startedAt,
      reserveSlot: true,
      deps: deps?.quotaDeps,
    });
    if (!gate.allowed) {
      return { status: gate.status ?? 429, data: { error: gate.error } };
    }
  } else if (adapter.pricingMode === 'paid_per_use') {
    const gate = await enforceStudioQuotaGate({
      idToken: user.idToken,
      providerId: adapter.providerId,
      modelId: adapter.modelId,
      phase: 'health_check',
      pricingMode: adapter.pricingMode,
      performedByUid: user.uid,
      performedByEmail: user.email,
      startedAt,
      reserveSlot: false,
      deps: deps?.quotaDeps,
    });
    if (!gate.allowed) {
      return { status: gate.status ?? 402, data: { error: gate.error } };
    }
  }

  let health;
  try {
    const rawHealth = await adapter.healthCheck();
    health = {
      ...rawHealth,
      message: redactSensitiveErrorMessage(rawHealth.message || 'Sem resposta detalhada.'),
    };
  } catch (err) {
    health = {
      ok: false,
      providerId: adapter.providerId,
      modelId: adapter.modelId,
      configured: adapter.isConfigured(),
      durationMs: Date.now() - startedAt,
      message: redactSensitiveErrorMessage(
        err instanceof Error ? err.message : 'Erro inesperado ao testar o provider.',
      ),
    };
  }

  await writeLog({
    idToken: user.idToken,
    providerId: adapter.providerId,
    modelId: adapter.modelId,
    phase: 'health_check',
    status: health.ok ? 'success' : 'error',
    durationMs: health.durationMs,
    pricingMode: adapter.pricingMode,
    note: health.message,
    errorMessage: health.ok ? undefined : health.message,
    performedByUid: user.uid,
    performedByEmail: user.email,
  });

  return { status: 200, data: health };
}

export async function handleStudioAnalyze(
  user: VerifiedUser,
  rawBody: unknown,
): Promise<ApiActionResult> {
  const startedAt = Date.now();
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as {
    imageDataUrl?: unknown;
    sceneName?: unknown;
    sceneHint?: unknown;
    productNameHint?: unknown;
  };

  const imageDataUrl = typeof body.imageDataUrl === 'string' ? body.imageDataUrl.trim() : '';
  const sceneName = sanitize(body.sceneName || 'Champagne Studio', 60);
  const sceneHint = sanitize(body.sceneHint || '', 240);
  const productNameHint = sanitize(body.productNameHint || '', 100);

  try {
    const gate = await enforceStudioQuotaGate({
      idToken: user.idToken,
      providerId: 'gemini',
      modelId: GEMINI_TEXT_PRIMARY_MODEL,
      phase: 'analyze',
      pricingMode: 'free_quota_limited',
      performedByUid: user.uid,
      performedByEmail: user.email,
      startedAt,
    });
    if (!gate.allowed || !gate.quota) {
      return {
        status: gate.status ?? 429,
        data: { error: gate.error ?? 'Quota mensal indisponível ou esgotada.' },
      };
    }

    const parsed = parseValidatedImageDataUrl(
      imageDataUrl,
      gate.quota.maxImageUploadMb * 1024 * 1024,
    );

    const result = await analyzeJewelryWithFallback(
      {
        imageBase64: parsed.base64,
        mimeType: parsed.mimeType,
        sceneName,
        sceneHint,
        productNameHint: productNameHint || undefined,
      },
      {
        idToken: user.idToken,
        performedByUid: user.uid,
        performedByEmail: user.email,
      },
    );

    await writeAiUsageLogRest({
      idToken: user.idToken,
      providerId: result.analysis.providerId,
      modelId: result.analysis.modelId || GEMINI_TEXT_PRIMARY_MODEL,
      phase: 'analyze',
      status: 'success',
      durationMs: result.durationMs,
      pricingMode: 'free_quota_limited',
      note: `Fase A/B concluída via ${result.analysis.providerId} (${result.analysis.jewelryType}) para cenário ${sceneName}.`,
      performedByUid: user.uid,
      performedByEmail: user.email,
    });

    return { status: 200, data: result };
  } catch (error) {
    const msg = redactSensitiveErrorMessage(
      error instanceof Error ? error.message : 'Erro ao analisar fotografia com IA gratuita.',
    );
    const errProvider =
      error instanceof ProviderExecutionError ? error.providerId : 'gemini';
    const errModel =
      error instanceof ProviderExecutionError ? error.modelId : GEMINI_TEXT_PRIMARY_MODEL;
    await writeAiUsageLogRest({
      idToken: user.idToken,
      providerId: errProvider,
      modelId: errModel,
      phase: 'analyze',
      status:
        error instanceof ProviderExecutionError && error.paymentRequired
          ? 'blocked_cost_control'
          : 'error',
      durationMs: Date.now() - startedAt,
      pricingMode: 'free_quota_limited',
      note: 'Falha na Fase A/B de análise visual.',
      errorMessage: msg,
      performedByUid: user.uid,
      performedByEmail: user.email,
    });
    const status =
      error instanceof ProviderExecutionError && error.statusCode
        ? error.statusCode >= 500
          ? 502
          : error.statusCode
        : 400;
    return { status, data: { error: msg } };
  }
}

export async function handleStudioEdit(
  user: VerifiedUser,
  rawBody: unknown,
): Promise<ApiActionResult> {
  const startedAt = Date.now();
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as {
    providerId?: unknown;
    modelId?: unknown;
    imageDataUrl?: unknown;
    maskDataUrl?: unknown;
    denoisingStrength?: unknown;
    autoFallback?: unknown;
    sceneName?: unknown;
    sceneHint?: unknown;
    artisticDirection?: unknown;
    analysis?: unknown;
    aspectRatio?: unknown;
  };

  const rawProviderId = sanitize(body.providerId, 40) || 'auto';
  const isAutoChain = rawProviderId === 'auto';
  const providerId = rawProviderId as ImageProviderId;
  const modelId = sanitize(body.modelId, 120);
  const autoFallback = isAutoChain ? true : body.autoFallback !== false;
  const imageDataUrl = typeof body.imageDataUrl === 'string' ? body.imageDataUrl.trim() : '';
  const maskDataUrl = typeof body.maskDataUrl === 'string' ? body.maskDataUrl.trim() : '';
  const denoisingStrength =
    typeof body.denoisingStrength === 'number' && Number.isFinite(body.denoisingStrength)
      ? body.denoisingStrength
      : undefined;
  const sceneName = sanitize(body.sceneName || 'Champagne Studio', 60);
  const sceneHint = sanitize(body.sceneHint || '', 260);
  const artisticDirection = sanitize(body.artisticDirection || '', 600);
  const rawRatio = sanitize(body.aspectRatio || '1:1', 10);
  const aspectRatio =
    rawRatio === '4:5' || rawRatio === '9:16' || rawRatio === '16:9' ? rawRatio : '1:1';

  const adapter = isAutoChain ? undefined : findAdapter(providerId, modelId);
  if (!isAutoChain && !adapter) {
    return { status: 404, data: { error: 'Provider ou modelo de edição não encontrado.' } };
  }

  try {
    let preQuota;
    try {
      preQuota = await getStudioQuotaConfig(user.idToken);
    } catch (err) {
      return { status: 503, data: { error: formatSafeErrorDetail(err) } };
    }

    if (adapter) {
      const capability = resolveAdapterCapability(adapter, preQuota.allowPaidProviders, false);

      if (capability.availability === 'unverified_model') {
        return {
          status: 400,
          data: {
            error: `O modelo ${adapter.modelLabel} ainda não está verificado em produção e não simula resultados.`,
          },
        };
      }

      if ((adapter.modality && adapter.modality !== 'image_edit') || capability.availability === 'unsupported_editing') {
        return {
          status: 400,
          data: {
            error: `${adapter.modelLabel} executa apenas texto/visão e não suporta edição de imagem preservando a peça original.`,
          },
        };
      }

      if (capability.availability === 'paid_locked') {
        await writeAiUsageLogRest({
          idToken: user.idToken,
          providerId: adapter.providerId,
          modelId: adapter.modelId,
          phase: 'edit',
          status: 'blocked_cost_control',
          durationMs: Date.now() - startedAt,
          pricingMode: adapter.pricingMode,
          note: 'Bloqueado — sem plano pago (allowPaidProviders=false).',
          errorMessage: 'Provider pago não autorizado pela proprietária.',
          performedByUid: user.uid,
          performedByEmail: user.email,
        });
        return {
          status: 402,
          data: {
            error: `${adapter.modelLabel}: Bloqueado — sem plano pago. Nenhuma chamada paga foi efetuada.`,
          },
        };
      }

      if (capability.availability === 'quota_exhausted' && adapter.quotaBlockedReason) {
        const reason = adapter.quotaBlockedReason;
        await writeAiUsageLogRest({
          idToken: user.idToken,
          providerId: adapter.providerId,
          modelId: adapter.modelId,
          phase: 'edit',
          status: 'blocked_cost_control',
          durationMs: Date.now() - startedAt,
          pricingMode: adapter.pricingMode,
          note: reason,
          errorMessage: reason,
          performedByUid: user.uid,
          performedByEmail: user.email,
        });
        return {
          status: 429,
          data: { error: reason },
        };
      }

      if (capability.availability === 'missing_key' && !autoFallback) {
        return {
          status: 400,
          data: {
            error: `Chave de API / binding não configurado no servidor para ${adapter.providerLabel}.`,
          },
        };
      }
    }

    const maxBytesLimit = adapter
      ? Math.min(adapter.maxImageSizeBytes, preQuota.maxImageUploadMb * 1024 * 1024)
      : preQuota.maxImageUploadMb * 1024 * 1024;

    const parsed = parseValidatedImageDataUrl(imageDataUrl, maxBytesLimit);
    const parsedMask = maskDataUrl
      ? parseValidatedImageDataUrl(maskDataUrl, maxBytesLimit)
      : undefined;

    const gate = await enforceStudioQuotaGate({
      idToken: user.idToken,
      providerId: adapter?.providerId ?? 'pixelcut',
      modelId: adapter?.modelId ?? 'free-edit-chain',
      phase: 'edit',
      pricingMode: adapter?.pricingMode ?? 'free_quota_limited',
      performedByUid: user.uid,
      performedByEmail: user.email,
      startedAt,
      reserveSlot: true,
    });
    if (!gate.allowed || !gate.quota) {
      return {
        status: gate.status ?? 429,
        data: { error: gate.error ?? 'Quota mensal indisponível ou esgotada.' },
      };
    }

    const safeAnalysis = sanitizeProductAnalysis(body.analysis);

    const editResult = await editImageWithFallbackChain(
      {
        startFrom: isAutoChain
          ? 'auto'
          : { providerId: adapter!.providerId, modelId: adapter!.modelId },
        autoFallback,
        allowPaidProviders: preQuota.allowPaidProviders,
        maxUploadBytes: maxBytesLimit,
        editRequest: {
          imageBase64: parsed.base64,
          mimeType: parsed.mimeType,
          sceneName,
          sceneHint,
          artisticDirection,
          analysis: safeAnalysis,
          aspectRatio,
          maskBase64: parsedMask?.base64,
          denoisingStrength,
        },
      },
      {
        idToken: user.idToken,
        performedByUid: user.uid,
        performedByEmail: user.email,
      },
    );

    await writeAiUsageLogRest({
      idToken: user.idToken,
      providerId: editResult.providerId,
      modelId: editResult.modelId,
      phase: 'edit',
      status: 'success',
      durationMs: editResult.durationMs,
      pricingMode: adapter?.pricingMode ?? 'free_quota_limited',
      note: `Fase C executada via ${editResult.providerId} em cenário ${sceneName}.`,
      performedByUid: user.uid,
      performedByEmail: user.email,
    });

    return { status: 200, data: editResult };
  } catch (error) {
    const msg = redactSensitiveErrorMessage(
      error instanceof Error ? error.message : 'Erro na edição de imagem.',
    );
    const errProvider =
      error instanceof ProviderExecutionError
        ? error.providerId
        : (adapter?.providerId ?? 'pixelcut');
    const errModel =
      error instanceof ProviderExecutionError
        ? error.modelId
        : (adapter?.modelId ?? 'free-edit-chain');
    await writeAiUsageLogRest({
      idToken: user.idToken,
      providerId: errProvider,
      modelId: errModel,
      phase: 'edit',
      status:
        error instanceof ProviderExecutionError && error.paymentRequired
          ? 'blocked_cost_control'
          : 'error',
      durationMs: Date.now() - startedAt,
      pricingMode: adapter?.pricingMode ?? 'free_quota_limited',
      note: `Erro durante Fase C (${sceneName}).`,
      errorMessage: msg,
      performedByUid: user.uid,
      performedByEmail: user.email,
    });
    const httpStatus =
      error instanceof ProviderExecutionError && error.statusCode
        ? error.statusCode >= 500
          ? 502
          : error.statusCode
        : msg.includes('PERMISSION_DENIED') || msg.includes('RESOURCE_EXHAUSTED')
          ? 402
          : 502;
    return { status: httpStatus, data: { error: msg } };
  }
}
