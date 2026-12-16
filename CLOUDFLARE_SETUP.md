# Guia de Publicação GitHub + Cloudflare Workers (Plano Gratuito) — VASS-ACESSÓRIOS

Este guia detalha como publicar a **VASS-ACESSÓRIOS** com orçamento **0 Kz**, utilizando o repositório GitHub (`vass-acessorios`), **Cloudflare Workers + Workers Static Assets** em subdomínio gratuito `workers.dev` e a mesma base de dados/autenticação **Firebase**.

> **Nota sobre o subdomínio `workers.dev`:** A Cloudflare atribui automaticamente o subdomínio da sua conta (`https://vass-acessorios.<seu-subdominio>.workers.dev`) após a criação/deploy do Worker. Não inventar nem fixar subdomínios de terceiros no código.

---

## 1. Arquitetura em Cloudflare Workers + Static Assets

```text
Repositório GitHub: vass-acessorios
 ├── Worker Principal: vass-acessorios (wrangler.toml)
 │    ├── Entrypoint:       src/worker.ts (/api/* e proteção /admin*)
 │    ├── Build Command:    npm run build
 │    ├── Static Assets:    ./dist (not_found_handling = "single-page-application")
 │    └── URL atribuído:    https://vass-acessorios.<seu-subdominio>.workers.dev
 │
 └── Worker Admin Independente (opcional): vass-acessorios-admin (wrangler.admin.toml)
      ├── Entrypoint:       src/worker.ts (WORKER_MODE = "admin")
      ├── Build Command:    npm run build:admin
      ├── Static Assets:    ./dist-admin (not_found_handling = "single-page-application")
      ├── VITE_API_BASE_URL = https://vass-acessorios.<seu-subdominio>.workers.dev
      └── URL atribuído:    https://vass-acessorios-admin.<seu-subdominio>.workers.dev
             │
             ▼ Mesma infraestrutura Firebase & Backend (/api/*)
     Cloud Firestore + Firebase Auth + Firebase Storage + Provedores IA
```

- **Por que o erro `"Missing entry-point to Worker script or assets directory"` ocorria:** anteriormente `wrangler.toml` usava `pages_build_output_dir` (exclusivo do Cloudflare Pages), incompatível com `npx wrangler deploy`. Com `main = "src/worker.ts"` e `[assets] directory = "./dist"`, o comando `npx wrangler deploy` publica simultaneamente o Worker `/api/*` e os ficheiros estáticos compilados em `dist/`.
- **Rotas SPA:** `not_found_handling = "single-page-application"` serve `index.html` em navegações diretas (`/produtos`, `/sobre`, `/admin/login`), enquanto `run_worker_first = ["/api/*", "/admin", "/admin/*"]` garante que `/api/*` nunca devolve HTML e `/admin*` recebe sempre `X-Robots-Tag: noindex, nofollow`, `X-Frame-Options: DENY` e `Cache-Control: no-store`.
- **CORS seguro:** `src/backend/vassApiCore.ts` valida pedidos same-origin, Workers irmãos da mesma conta Cloudflare (`*.<conta>.workers.dev`) e origens explicitamente configuradas em `APP_URL`, `STOREFRONT_URL` e `ADMIN_URL`.

---

## 2. Configuração Cloudflare Workers Builds (GitHub) ou CLI

### A. Integração GitHub → Cloudflare Workers Builds
No painel Cloudflare (**Workers & Pages → Create → Import a repository**):
- **Build command:** `npm run build`
- **Deploy command:** `npx wrangler deploy`
- **Root directory:** `/`

### B. Deploy Manual por CLI
```bash
# Worker principal (Loja + API + Admin sob /admin)
npm run build
npx wrangler deploy
# ou diretamente: npm run deploy

# Worker administrativo separado (opcional, após publicar o Worker principal)
VITE_API_BASE_URL="https://vass-acessorios.<seu-subdominio>.workers.dev" \
VITE_STOREFRONT_URL="https://vass-acessorios.<seu-subdominio>.workers.dev" \
npm run build:admin
npx wrangler deploy -c wrangler.admin.toml
```

---

## 3. Variáveis e Segredos no Cloudflare Worker

### Secrets (Runtime do Worker — NUNCA usar prefixo `VITE_`)
Configurar via Dashboard ou `npx wrangler secret put <NOME>`:

| Segredo | Obrigatório | Finalidade |
| --- | --- | --- |
| `GEMINI_API_KEY` | Sim (para IA) | Copywriting, geração e análise de peças no VASS Creative Studio. |
| `APP_URL` | Recomendado | URL `workers.dev` atribuído ao Worker principal. |
| `HUGGINGFACE_API_KEY` | Opcional | Edição de imagens gratuita via Hugging Face Inference Router. |
| `CLOUDFLARE_ACCOUNT_ID` | Opcional | Workers AI (até 10.000 Neurons/dia gratuitos). |
| `CLOUDFLARE_API_TOKEN` | Opcional | Workers AI API Token. |
| `NVIDIA_API_KEY` | Opcional | Diagnóstico NVIDIA NIM. |
| `APMIX_API_KEY` | Opcional | Gateway comercial Apimix.ai (bloqueado por omissão). |

### Variáveis de Build (`VITE_*` — apenas quando usar Worker Admin separado)
- `VITE_APP_TARGET=admin`
- `VITE_API_BASE_URL=https://vass-acessorios.<seu-subdominio>.workers.dev`
- `VITE_STOREFRONT_URL=https://vass-acessorios.<seu-subdominio>.workers.dev`

*(Não adicionar segredos de API no Worker administrativo separado; todas as chamadas autenticadas vão para o Worker principal.)*

---

## 4. Configuração Obrigatória no Firebase Console

Após o primeiro deploy do Worker revelar o seu URL `workers.dev`:

1. Abrir **Firebase Console** → projeto **`gen-lang-client-0172401259`**.
2. Ir a **Authentication → Settings → Authorized domains → Add domain**.
3. Adicionar o domínio atribuído pela Cloudflare (ex.: `vass-acessorios.<seu-subdominio>.workers.dev` e, se usar Worker separado, `vass-acessorios-admin.<seu-subdominio>.workers.dev`).
4. Em **Storage**, ativar **Firebase Storage** (plano Spark gratuito) e aplicar `storage.rules` — obrigatório para carregamentos de imagem em produção, pois Cloudflare Workers não possui disco local persistente (`/uploads`).

---

## 5. Segredos no GitHub Actions (`.github/workflows/deploy-cloudflare.yml`)

1. No GitHub: **Settings → Secrets and variables → Actions → Repository secrets**:
   - `CLOUDFLARE_ACCOUNT_ID`
   - `CLOUDFLARE_API_TOKEN` (token com permissão *Edit Cloudflare Workers*)
2. *(Opcional)* Para publicar também `vass-acessorios-admin`, definir em **Actions → Variables** `STOREFRONT_WORKERS_URL` com o URL `https://vass-acessorios.<seu-subdominio>.workers.dev`.

---

## 6. Limites do Plano Gratuito (Orçamento 0 Kz)

- **Cloudflare Workers Free:** até **100.000 pedidos/dia** ao script Worker e entrega gratuita de Static Assets (`dist/`).
- **Armazenamento de ficheiros:** em Cloudflare Workers o disco local é efémero (`POST /api/media/upload` devolve HTTP `501`), devendo utilizar-se **Firebase Cloud Storage** ou URLs HTTPS externos nas Configurações da loja.
- **Firebase Spark Free:** Firestore (50.000 leituras, 20.000 escritas, 20.000 remoções/dia) + Authentication gratuito.
