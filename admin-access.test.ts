/**
 * Suite real de verificação da separação Loja Pública vs Painel Admin Independente — VASS-ACESSÓRIOS.
 * Valida:
 *  1-4. Remoção total de referências administrativas da loja pública.
 *  5-6. Rotas independentes /admin/*, redirecionamentos e 13 secções do painel.
 *  7-8. Autorização exclusiva de rotaao.inc@gmail.com no backend e frontend.
 *  9. Cabeçalhos HTTP de proteção (/admin*) e recusa 401 em todos os endpoints protegidos.
 *  10-12. Infraestrutura partilhada e fluxo Rascunho -> Aprovação -> Publicação.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {
  AUTHORIZED_ADMINS,
  getAuthorizedAdminEmails,
  getAuthorizedAdminUids,
  isAuthorizedAdminEmail,
  isAuthorizedAdminIdentity,
  isAuthorizedAdminUidForEmail,
} from './src/config/admins.ts';
import { DEFAULT_HERO_SLIDES } from './src/config/brand.ts';
import {
  buildAdminPathname,
  buildPublicPathname,
  evaluateAdminAccess,
  isAdminPathname,
  parseAppPathname,
  resolveAdminRedirectPathname,
} from './src/router/routes.ts';
import { checkIsAdminUser, createVassApp } from './server.ts';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf-8');
}

async function runTests(): Promise<void> {
  // 1-4. Separação da Loja Pública (zero referências administrativas)
  const publicFiles = [
    'index.html',
    'src/layouts/BoutiqueLayout.tsx',
    'src/pages/BoutiquePage.tsx',
    'src/pages/AboutContactPages.tsx',
    'src/pages/AccountPage.tsx',
    'src/pages/ProductDetailPage.tsx',
    'src/components/CartDrawer.tsx',
    'src/components/FavoritesDrawer.tsx',
    'src/components/ProductCard.tsx',
    'src/components/OfflineIndicator.tsx',
    'src/components/PWAInstallButton.tsx',
    'src/config/realProductCatalog.ts',
    'public/offline.html',
  ];

  const forbiddenPublicPatterns = [
    /BrandIdentityPage/i,
    /MarketingStudioPage/i,
    /Identidade Visual/i,
    /Marketing Studio/i,
    /\/admin\b/i,
    /fetchBrandIdentityDraftAdmin/,
    /useAuth\s*\(.*isAdmin/,
  ];

  for (const relPath of publicFiles) {
    const content = readProjectFile(relPath);
    for (const pattern of forbiddenPublicPatterns) {
      assert.ok(
        !pattern.test(content),
        `Ficheiro público ${relPath} não pode conter referência administrativa (${pattern})`,
      );
    }
  }

  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'src/pages/BrandIdentityPage.tsx')),
    false,
    'src/pages/BrandIdentityPage.tsx deve ter sido removido da interface pública',
  );
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), 'src/pages/MarketingStudioPage.tsx')),
    false,
    'src/pages/MarketingStudioPage.tsx deve ter sido removido da interface pública',
  );

  // Rotas públicas resolvem em appMode === 'public'
  const publicPaths = [
    ['/', 'boutique'],
    ['/produtos', 'produtos'],
    ['/produto/brincos-1', 'produto'],
    ['/sobre', 'sobre'],
    ['/contactos', 'contactos'],
    ['/conta', 'conta'],
  ] as const;

  for (const [pathStr, expectedRoute] of publicPaths) {
    const parsed = parseAppPathname(pathStr);
    assert.equal(parsed.appMode, 'public', `${pathStr} deve resolver em appMode public`);
    assert.equal(parsed.publicRoute, expectedRoute);
    assert.equal(isAdminPathname(pathStr), false);
    assert.equal(
      resolveAdminRedirectPathname({ pathname: pathStr, accessDecision: 'unauthenticated' }),
      null,
    );
  }

  assert.equal(buildPublicPathname('boutique'), '/');
  assert.equal(buildPublicPathname('produto', { productId: 'colar-1' }), '/produto/colar-1');
  assert.equal(parseAppPathname('/carrinho').cartStep, 'cart');
  assert.equal(parseAppPathname('/checkout').cartStep, 'checkout');
  assert.equal(parseAppPathname('/carrinho').appMode, 'public');
  assert.equal(parseAppPathname('/checkout').appMode, 'public');

  // 5-6. Rotas administrativas independentes e redirecionamentos /admin -> /admin/login ou /admin/dashboard
  const adminSections = [
    'dashboard',
    'produtos',
    'catalogo-visual',
    'categorias',
    'encomendas',
    'clientes',
    'stock',
    'pagamentos',
    'identidade-visual',
    'marketing-studio',
    'assets',
    'configuracoes',
    'administradores',
    'seguranca',
  ] as const;

  for (const section of adminSections) {
    const adminUrl = buildAdminPathname(section);
    assert.equal(adminUrl, `/admin/${section}`);
    const parsed = parseAppPathname(adminUrl);
    assert.equal(parsed.appMode, 'admin');
    assert.equal(parsed.adminSection, section);
    assert.equal(parsed.isAdminLoginPath, false);
    assert.equal(isAdminPathname(adminUrl), true);

    assert.equal(
      resolveAdminRedirectPathname({ pathname: adminUrl, accessDecision: 'unauthenticated' }),
      '/admin/login',
    );
    assert.equal(
      resolveAdminRedirectPathname({ pathname: adminUrl, accessDecision: 'forbidden' }),
      '/admin/login',
    );
    assert.equal(
      resolveAdminRedirectPathname({ pathname: adminUrl, accessDecision: 'granted' }),
      null,
    );
  }

  // Aliases e login / entrada /admin
  assert.equal(parseAppPathname('/admin/login').isAdminLoginPath, true);
  assert.equal(parseAppPathname('/admin/studio').adminSection, 'marketing-studio');
  assert.equal(parseAppPathname('/admin/identidade').adminSection, 'identidade-visual');
  assert.equal(parseAppPathname('/admin/biblioteca-assets').adminSection, 'assets');
  assert.equal(parseAppPathname('/admin/galeria-visual').adminSection, 'catalogo-visual');

  assert.equal(
    resolveAdminRedirectPathname({ pathname: '/admin', accessDecision: 'unauthenticated' }),
    '/admin/login',
  );
  assert.equal(
    resolveAdminRedirectPathname({ pathname: '/admin/login', accessDecision: 'unauthenticated' }),
    null,
  );
  assert.equal(
    resolveAdminRedirectPathname({ pathname: '/admin', accessDecision: 'granted' }),
    '/admin/dashboard',
  );
  assert.equal(
    resolveAdminRedirectPathname({ pathname: '/admin/login', accessDecision: 'granted' }),
    '/admin/dashboard',
  );
  assert.equal(
    resolveAdminRedirectPathname({ pathname: '/admin/studio', accessDecision: 'granted' }),
    '/admin/marketing-studio',
  );

  // 7-8. Configuração centralizada e verificação de autorização (allowlist de 3 administradores)
  assert.deepEqual(
    [...getAuthorizedAdminEmails()].sort(),
    [
      'ameliaernesto55@gmail.com',
      'domingosfelisminoernesto@gmail.com',
      'rotaao.inc@gmail.com',
    ],
  );
  assert.equal(isAuthorizedAdminEmail('rotaao.inc@gmail.com'), true);
  assert.equal(isAuthorizedAdminEmail('  ROTAAO.INC@GMAIL.COM  '), true);
  assert.equal(isAuthorizedAdminEmail('ameliaernesto55@gmail.com'), true);
  assert.equal(isAuthorizedAdminEmail('domingosfelisminoernesto@gmail.com'), true);
  assert.equal(isAuthorizedAdminEmail('fed.tech1002@gmail.com'), false);
  assert.equal(isAuthorizedAdminEmail('cliente@exemplo.com'), false);
  assert.equal(isAuthorizedAdminEmail(''), false);
  assert.equal(isAuthorizedAdminEmail(null), false);

  for (const activeEmail of [
    'ameliaernesto55@gmail.com',
    'rotaao.inc@gmail.com',
    'domingosfelisminoernesto@gmail.com',
  ]) {
    const entry = AUTHORIZED_ADMINS.find((e) => e.email === activeEmail);
    assert.ok(entry, `${activeEmail} deve existir em AUTHORIZED_ADMINS`);
    assert.equal(entry.active, true, `${activeEmail} deve estar ativo`);

    const verifiedRes = await checkIsAdminUser({
      uid: `uid-${activeEmail}`,
      email: activeEmail,
      emailVerified: true,
      idToken: 'token-check',
    });
    assert.equal(verifiedRes.authorized, true);
    assert.equal(verifiedRes.code, 'authorized');
  }

  const unverifiedTestAdmin = await checkIsAdminUser({
    uid: 'uid-test-admin',
    email: 'rotaao.inc@gmail.com',
    emailVerified: false,
    idToken: 'token-check',
  });
  assert.equal(unverifiedTestAdmin.authorized, false);
  assert.equal(unverifiedTestAdmin.code, 'email_unverified');

  // UID explícito vinculado à conta Email/Palavra-passe autorizada (jedSHVAurPfx13YxcvazDzP2GQ22)
  assert.deepEqual(getAuthorizedAdminUids(), ['jedSHVAurPfx13YxcvazDzP2GQ22']);
  assert.equal(isAuthorizedAdminUidForEmail('jedSHVAurPfx13YxcvazDzP2GQ22', 'rotaao.inc@gmail.com'), true);
  assert.equal(isAuthorizedAdminUidForEmail('jedSHVAurPfx13YxcvazDzP2GQ22', 'fed.tech1002@gmail.com'), false);
  assert.equal(isAuthorizedAdminUidForEmail('uid-aleatorio', 'rotaao.inc@gmail.com'), false);
  assert.equal(
    isAuthorizedAdminIdentity({
      uid: 'jedSHVAurPfx13YxcvazDzP2GQ22',
      email: 'rotaao.inc@gmail.com',
      emailVerified: false,
    }),
    true,
  );
  assert.equal(
    isAuthorizedAdminIdentity({
      uid: 'uid-aleatorio',
      email: 'rotaao.inc@gmail.com',
      emailVerified: false,
    }),
    false,
  );

  const allowlistedUidAdmin = await checkIsAdminUser({
    uid: 'jedSHVAurPfx13YxcvazDzP2GQ22',
    email: 'rotaao.inc@gmail.com',
    emailVerified: false,
    idToken: 'token-check',
  });
  assert.equal(allowlistedUidAdmin.authorized, true);
  assert.equal(allowlistedUidAdmin.code, 'authorized');

  const wrongEmailWithAllowlistedUid = await checkIsAdminUser({
    uid: 'jedSHVAurPfx13YxcvazDzP2GQ22',
    email: 'fed.tech1002@gmail.com',
    emailVerified: false,
    idToken: 'token-check',
  });
  assert.equal(wrongEmailWithAllowlistedUid.authorized, false);
  assert.equal(wrongEmailWithAllowlistedUid.code, 'email_unverified');

  for (const unauthorizedEmail of [
    'fed.tech1002@gmail.com',
    'cliente@exemplo.com',
  ]) {
    const res = await checkIsAdminUser({
      uid: 'uid-other',
      email: unauthorizedEmail,
      emailVerified: true,
      idToken: 'invalid-token',
    });
    assert.equal(res.authorized, false, `${unauthorizedEmail} deve ser recusado`);
    assert.equal(res.code, 'forbidden_admin');
  }

  const anonymousCheck = await checkIsAdminUser(null);
  assert.equal(anonymousCheck.authorized, false);
  assert.equal(anonymousCheck.code, 'unauthenticated');

  assert.equal(
    evaluateAdminAccess({
      authReady: true,
      hasUser: false,
      emailVerified: false,
      isAuthorizedEmail: false,
      backendVerified: false,
    }),
    'unauthenticated',
  );
  assert.equal(
    evaluateAdminAccess({
      authReady: true,
      hasUser: true,
      emailVerified: false,
      isAuthorizedEmail: true,
      backendVerified: false,
    }),
    'email_unverified',
  );
  assert.equal(
    evaluateAdminAccess({
      authReady: true,
      hasUser: true,
      emailVerified: false,
      isAuthorizedEmail: true,
      isUidAllowlisted: true,
      backendVerified: true,
    }),
    'granted',
  );
  assert.equal(
    evaluateAdminAccess({
      authReady: true,
      hasUser: true,
      emailVerified: true,
      isAuthorizedEmail: false,
      backendVerified: false,
    }),
    'forbidden',
  );
  assert.equal(
    evaluateAdminAccess({
      authReady: true,
      hasUser: true,
      emailVerified: true,
      isAuthorizedEmail: true,
      backendVerified: false,
    }),
    'forbidden',
  );
  assert.equal(
    evaluateAdminAccess({
      authReady: true,
      hasUser: true,
      emailVerified: true,
      isAuthorizedEmail: true,
      backendVerified: true,
    }),
    'granted',
  );

  // 9. Testes HTTP reais: cabeçalhos /admin* e bloqueio 401 nos endpoints protegidos
  const app = await createVassApp({ enableVite: false });
  const server = await new Promise<http.Server>((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });

  try {
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-robots-tag'), null);

    for (const adminRoute of ['/admin', '/admin/login', '/admin/dashboard', '/admin/identidade-visual']) {
      const adminRouteRes = await fetch(`${baseUrl}${adminRoute}`);
      assert.equal(
        adminRouteRes.headers.get('x-robots-tag'),
        'noindex, nofollow',
        `${adminRoute} deve devolver X-Robots-Tag: noindex, nofollow`,
      );
      assert.match(
        adminRouteRes.headers.get('cache-control') || '',
        /no-store/,
        `${adminRoute} deve devolver Cache-Control com no-store`,
      );
    }

    const protectedEndpoints: Array<{ method: 'GET' | 'POST'; path: string; body?: unknown }> = [
      { method: 'GET', path: '/api/admin/session' },
      {
        method: 'POST',
        path: '/api/admin/stock/movement',
        body: { productId: 'brincos-1', type: 'ajuste', quantity: 99, reason: 'teste' },
      },
      {
        method: 'POST',
        path: '/api/admin/orders/transition',
        body: { orderId: 'order-1', toStatus: 'pagamento_confirmado', note: 'teste' },
      },
      {
        method: 'POST',
        path: '/api/media/upload',
        body: { dataUrl: 'data:image/png;base64,AA==', prefix: 'teste' },
      },
      {
        method: 'POST',
        path: '/api/marketing/generate-copy',
        body: { productName: 'Teste', categoryName: 'Brincos', priceAoaFormatted: '5.000 Kz' },
      },
      {
        method: 'POST',
        path: '/api/marketing/generate-image',
        body: { productName: 'Teste', categoryName: 'Brincos', format: 'square_1080' },
      },
      { method: 'GET', path: '/api/studio/providers' },
      {
        method: 'POST',
        path: '/api/studio/providers/health',
        body: { providerId: 'gemini', modelId: 'gemini-2.5-flash' },
      },
      {
        method: 'POST',
        path: '/api/studio/analyze',
        body: { imageDataUrl: 'data:image/png;base64,AA==' },
      },
      {
        method: 'POST',
        path: '/api/studio/edit',
        body: {
          providerId: 'gemini',
          modelId: 'gemini-2.5-flash-image',
          imageDataUrl: 'data:image/png;base64,AA==',
        },
      },
      {
        method: 'POST',
        path: '/api/orders/checkout',
        body: { customerName: 'Teste', items: [] },
      },
    ];

    for (const endpoint of protectedEndpoints) {
      const noAuthRes = await fetch(`${baseUrl}${endpoint.path}`, {
        method: endpoint.method,
        headers: endpoint.body ? { 'Content-Type': 'application/json' } : undefined,
        body: endpoint.body ? JSON.stringify(endpoint.body) : undefined,
      });
      assert.equal(
        noAuthRes.status,
        401,
        `${endpoint.method} ${endpoint.path} sem autenticação deve devolver 401`,
      );

      const forgedAuthRes = await fetch(`${baseUrl}${endpoint.path}`, {
        method: endpoint.method,
        headers: {
          Authorization: 'Bearer forged.invalid.jwt.token',
          ...(endpoint.body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: endpoint.body ? JSON.stringify(endpoint.body) : undefined,
      });
      assert.equal(
        forgedAuthRes.status,
        401,
        `${endpoint.method} ${endpoint.path} com token forjado deve devolver 401`,
      );
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  // 10-12. Isolamento Rascunho -> Aprovação -> Publicação e Infraestrutura Partilhada
  const appCode = readProjectFile('src/App.tsx');
  assert.match(appCode, /lazy(?:WithRetry)?\(\(\) => import\('\.\/pages\/AdminPage'\)/);
  assert.match(appCode, /function BoutiqueAppRouter/);
  assert.match(appCode, /resolveAdminRedirectPathname/);

  const boutiquePageCode = readProjectFile('src/pages/BoutiquePage.tsx');
  assert.match(boutiquePageCode, /HeroCinematicSlider/);
  assert.match(boutiquePageCode, /publishedPromoBannerUrl/);
  assert.match(boutiquePageCode, /NOVAS PEÇAS, NOVOS ENCANTOS/);
  assert.match(boutiquePageCode, /REAL_EARRING_MODELS/);

  const adminPageCode = readProjectFile('src/pages/AdminPage.tsx');
  assert.match(adminPageCode, /AdminVisualCatalogTab/);
  assert.match(adminPageCode, /studioHandoff/);

  const adminVisualCode = readProjectFile('src/components/admin/AdminVisualIdentityTab.tsx');
  assert.match(adminVisualCode, /saveBrandIdentityDraftAdmin/);
  assert.match(adminVisualCode, /publishBrandIdentityToStoreAdmin/);

  const studioCode = readProjectFile('src/components/admin/VassCreativeStudio.tsx');
  assert.match(studioCode, /associateApprovedImageToProductAdmin/);
  assert.match(studioCode, /approveCampaignAdmin/);
  assert.match(studioCode, /upsertBrandAssetAdmin/);

  const assetsTabCode = readProjectFile('src/components/admin/AdminAssetsLibraryTab.tsx');
  assert.match(assetsTabCode, /associateApprovedImageToProductAdmin/);
  assert.match(assetsTabCode, /updateBrandAssetStatusAdmin/);

  // 13. Hero Cinematic Slider (4 slides editoriais distintos, ativos e publicados + imagens reais em disco)
  assert.equal(DEFAULT_HERO_SLIDES.length, 4);
  assert.deepEqual(
    DEFAULT_HERO_SLIDES.map((s) => s.title),
    [
      'VASS-ACESSÓRIOS',
      'Pequenos detalhes. Grande elegância.',
      'O teu estilo merece brilhar.',
      'Oferece beleza. Oferece elegância.',
    ],
  );
  assert.deepEqual(
    DEFAULT_HERO_SLIDES.map((s) => s.ctaLabel),
    ['Descobrir coleção', 'Explorar brincos', 'Ver coleção', 'Descobrir acessórios'],
  );
  for (const slide of DEFAULT_HERO_SLIDES) {
    assert.equal(slide.active, true);
    assert.equal(slide.status, 'approved');
    assert.equal(slide.publishedToStore, true);
    const desktopAssetPath = path.resolve(process.cwd(), slide.desktopImageUrl.replace(/^\//, ''));
    const mobileAssetPath = path.resolve(process.cwd(), slide.mobileImageUrl.replace(/^\//, ''));
    assert.ok(fs.existsSync(desktopAssetPath), `Imagem desktop em falta: ${slide.desktopImageUrl}`);
    assert.ok(fs.existsSync(mobileAssetPath), `Imagem mobile em falta: ${slide.mobileImageUrl}`);
  }
  const heroSliderCode = readProjectFile('src/components/HeroCinematicSlider.tsx');
  assert.match(heroSliderCode, /publishedHeroDesktopUrl/);
  assert.match(heroSliderCode, /publishedHeroMobileUrl/);
  assert.match(heroSliderCode, /publishedHeroSlides/);
  assert.match(heroSliderCode, /slide\.publishedToStore/);
  assert.match(heroSliderCode, /HERO_SLIDE_DURATION_MS\s*=\s*6000/);
  assert.match(heroSliderCode, /HERO_CROSSFADE_DURATION_S\s*=\s*1\.0/);
  assert.match(heroSliderCode, /visibilitychange/);
  assert.match(heroSliderCode, /useReducedMotion/);
  assert.match(adminVisualCode, /heroSlidesDraft/);

  // 14. Modos Split Builds Cloudflare Workers (store vs admin) + imagens WebP
  assert.equal(parseAppPathname('/admin/dashboard', 'store').appMode, 'public');
  assert.equal(isAdminPathname('/admin/dashboard', 'store'), false);
  assert.equal(
    resolveAdminRedirectPathname({
      pathname: '/admin',
      accessDecision: 'unauthenticated',
      appTarget: 'store',
    }),
    null,
  );

  assert.equal(parseAppPathname('/', 'admin').appMode, 'admin');
  assert.equal(parseAppPathname('/produtos', 'admin').adminSection, 'produtos');
  assert.equal(buildAdminPathname('stock', 'admin'), '/stock');
  assert.equal(
    resolveAdminRedirectPathname({
      pathname: '/',
      accessDecision: 'unauthenticated',
      appTarget: 'admin',
    }),
    '/login',
  );
  assert.equal(
    resolveAdminRedirectPathname({
      pathname: '/login',
      accessDecision: 'granted',
      appTarget: 'admin',
    }),
    '/dashboard',
  );

  const imagesDir = path.resolve(process.cwd(), 'src/assets/images');
  const jpgFiles = fs.readdirSync(imagesDir).filter((f) => f.endsWith('.jpg'));
  assert.ok(jpgFiles.length >= 28);
  for (const jpgFile of jpgFiles) {
    const webpSibling = path.join(imagesDir, jpgFile.replace(/\.jpg$/i, '.webp'));
    assert.ok(fs.existsSync(webpSibling), `Versão WebP em falta para ${jpgFile}`);
  }
  const realCatalogDir = path.resolve(process.cwd(), 'src/assets/images/real-catalog');
  const realCatalogJpgs = fs.readdirSync(realCatalogDir).filter((f) => f.endsWith('.jpg'));
  assert.ok(realCatalogJpgs.length >= 15);
  for (const jpgFile of realCatalogJpgs) {
    const webpSibling = path.join(realCatalogDir, jpgFile.replace(/\.jpg$/i, '.webp'));
    assert.ok(fs.existsSync(webpSibling), `Versão WebP em falta em real-catalog para ${jpgFile}`);
  }
  const safeImageCode = readProjectFile('src/components/SafeImage.tsx');
  assert.match(safeImageCode, /image\/webp/);
  assert.match(safeImageCode, /<picture/);

  console.log(
    'Todos os cenários de separação Loja Pública / Painel Admin, controlo de acesso e Hero Cinematic Slider passaram com sucesso.',
  );
}

runTests().catch((err) => {
  console.error('Falha nos testes de separação e acesso administrativo:', err);
  process.exit(1);
});
