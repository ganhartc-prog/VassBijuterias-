# Arquitetura — VASS-ACESSÓRIOS

A aplicação segue o modelo **Monólito Modular Full-Stack**, onde uma única base de código e uma única base de dados servem duas experiências visuais e de autorização completamente independentes.

## 1. Visão Geral das Camadas

```text
Browser / PWA (React 19 + Vite + Imagens WebP com fallback JPG)
 ├── Loja Pública (https://vass-acessorios.<conta>.workers.dev ou /)
 └── Painel Administrativo Independente (/admin/* ou https://vass-acessorios-admin.<conta>.workers.dev)
        │
        ▼ HTTPS / Bearer Firebase ID Token (via getApiUrl -> /api/* ou VITE_API_BASE_URL)
Núcleo API Partilhado (src/backend/vassApiCore.ts)
 ├── Adaptador Node.js: server.ts (Express, Porta 3000, /uploads locais, Vite dev/prod)
 └── Adaptador Edge:  src/worker.ts (Cloudflare Worker + Workers Static Assets, CORS restrito)
      ├── /api/health
      ├── /api/orders/checkout        (validação server-side de preços, taxas e limites)
      ├── /api/admin/session          (verificação de administrador autorizado + emailVerified)
      ├── /api/admin/stock/movement   (movimentos e transações atómicas de stock)
      ├── /api/admin/orders/transition (transições válidas de estado + baixa automática segura)
      └── /api/studio/* & /api/marketing/* (IA multimodal com controlo de quota e custos)
        │
        ▼ REST + Firebase SDK
Google Firebase (Projeto: gen-lang-client-0172401259)
 ├── Firebase Authentication
 ├── Cloud Firestore (BD: ai-studio-a3fc82e3-79f4-4379-8923-37bb82e72ead)
 └── Firebase Storage (recomendado para Cloudflare Workers) ou /public/uploads (servidor local Node)
```

## 2. Separação Loja Pública vs. Painel Administrativo

- **Cloudflare Workers + Static Assets (`wrangler.toml` & `wrangler.admin.toml`):**
  - `wrangler.toml` define o Worker `vass-acessorios` com `main = "src/worker.ts"`, `workers_dev = true`, `assets.directory = "./dist"`, `not_found_handling = "single-page-application"` e `run_worker_first = ["/api/*", "/admin", "/admin/*"]`.
  - `wrangler.admin.toml` permite publicar opcionalmente um segundo Worker isolado (`vass-acessorios-admin`) com `WORKER_MODE = "admin"` sobre `dist-admin/`.
- **Modos de Compilação (`VITE_APP_TARGET` em `vite.config.ts`, `src/App.tsx` e `src/router/routes.ts`):**
  - `unified` (`npm run build` → `dist/`): serve ambas as aplicações sob `vass-acessorios` (AI Studio / Node / Worker principal), com `AdminPage` em lazy chunk separado e proteção de cabeçalhos `/admin*` no servidor/Worker.
  - `store` (`npm run build:store` → `dist-store/`): elimina o chunk `AdminPage` do bundle final, gera `robots.txt` + `sitemap.xml` para o domínio configurado em `VITE_STOREFRONT_URL` e inclui `_headers`.
  - `admin` (`npm run build:admin` → `dist-admin/`): arranca diretamente no painel administrativo, injeta `<meta name="robots" content="noindex, nofollow" />`, `robots.txt` (`Disallow: /`), `_headers` com `X-Robots-Tag: noindex, nofollow` + `Cache-Control: no-store`, remove `sitemap.xml` e comunica com `VITE_API_BASE_URL`.
- **Service Worker PWA (`vite.config.ts`):** exclui `/api/*`, `/admin*` e `/uploads/*` na loja, faz cache *StaleWhileRevalidate* das imagens WebP/JPG e ativa modo `selfDestroying` no build exclusivo administrativo.

## 3. Modelo de Dados no Cloud Firestore

- `categories`: categorias do catálogo (`id`, `name`, `slug`, `imageUrl`, `order`).
- `products`: peças do catálogo (`id`, `name`, `priceAoa`, `stock`, `categoryId`, `imageUrl`, `galleryUrls`, `active`, `featured`, `isPromo`).
- `orders`: encomendas numeradas sequencialmente via `counters/orders_{ano}` (`VASS-YYYY-00001`).
- `stockMovements`: histórico auditável de entradas, saídas e ajustes de inventário.
- `users`: perfis de clientes e proprietária (`uid`, `email`, `displayName`, `phone`, `city`, `address`).
- `storeSettings/main`: configurações públicas da boutique (nome, slogan, horários, zonas de entrega, métodos de pagamento, URLs publicadas do Hero Slider e banner promocional).
- `brandIdentity/draft`: rascunho privado de identidade visual e slides hero antes de publicação na loja.
- `brandAssets`: biblioteca privada/aprovada de assets visuais geridos pelo painel.
- `studioConfig/settings` e `aiUsageLogs`: configuração de quotas/limites do Creative Studio e registos de utilização de IA.

## 4. Fluxo de Encomenda e Stock

1. A cliente adiciona peças ao carrinho (`CartContext.tsx`, persistido em `localStorage` apenas para itens locais).
2. No checkout, `CartDrawer.tsx` verifica estado online (`useOnlineStatus`) e exige autenticação do cliente.
3. O pedido é enviado para `POST /api/orders/checkout`. O servidor ignora preços enviados pelo cliente, lê os preços e o stock diretamente do Firestore dentro de transação e cria a encomenda em estado `aguardando_confirmacao`.
4. Após confirmação da cliente no WhatsApp (`https://wa.me/244944002965`) e validação no painel, o administrador avança a encomenda em `POST /api/admin/orders/transition`, efetuando a dedução atómica do stock apenas uma vez (`stockDeducted`).
