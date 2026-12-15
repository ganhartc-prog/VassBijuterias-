# Guia de Publicação GitHub + Cloudflare Pages (Plano Gratuito) — VASS-ACESSÓRIOS

Este guia detalha como publicar a **VASS-ACESSÓRIOS** com orçamento **0 Kz**, utilizando um único repositório GitHub (`vass-acessorios`), duas implantações independentes no **Cloudflare Pages** e a mesma base de dados/autenticação **Firebase**.

---

## 1. Arquitetura de Produção no Cloudflare Pages

```text
Repositório GitHub: vass-acessorios
 ├── Projeto 1: vass-acessorios (Loja Pública + API Backend Edge)
 │    ├── Build Command:   npm run build:store
 │    ├── Output Dir:      dist-store
 │    ├── Pages Functions: /functions/api/[[path]].ts -> /api/*
 │    └── URL:             https://vass-acessorios.pages.dev
 │
 └── Projeto 2: vass-acessorios-admin (Painel Administrativo Independente)
      ├── Build Command:   npm run build:admin
      ├── Output Dir:      dist-admin
      ├── VITE_API_BASE_URL = https://vass-acessorios.pages.dev
      └── URL:             https://vass-acessorios-admin.pages.dev
             │
             ▼ Mesma infraestrutura Firebase & Backend (/api/*)
     Cloud Firestore + Firebase Auth + Firebase Storage + Provedores IA
```

- A loja pública (`dist-store`) **não inclui** o chunk `AdminPage` no JavaScript compilado.
- O painel administrativo (`dist-admin`) inclui `<meta name="robots" content="noindex, nofollow" />`, `robots.txt` com `Disallow: /`, cabeçalho HTTP `X-Robots-Tag: noindex, nofollow`, `Cache-Control: no-store` e aponta todas as chamadas `/api/*` para `https://vass-acessorios.pages.dev`.
- Os cabeçalhos CORS em `functions/api/[[path]].ts` autorizam exclusivamente `https://vass-acessorios.pages.dev`, `https://vass-acessorios-admin.pages.dev`, pré-visualizações `https://*.vass-acessorios*.pages.dev` e `http://localhost:3000`.

### Modo Direto (Cloudflare Pages Padrão — Unificado em `dist/`)
Este projeto utiliza **Cloudflare Pages** (com `functions/api/[[path]].ts` e `pages_build_output_dir = "dist"` em `wrangler.toml`), **não Cloudflare Workers**.
- **Integração GitHub → Cloudflare Pages:** criar como projeto **Pages** (não Worker), com **Build command:** `npm run build` e **Build output directory:** `dist` (remover qualquer comando `npx wrangler deploy`).
- **Publicação manual por CLI:** `npx wrangler pages deploy dist --project-name=vass-acessorios` (ou `npm run deploy:pages`).

---

## 2. Variáveis de Ambiente no Cloudflare Pages

### A. Projeto `vass-acessorios` (Loja + API Edge)

**Build & Deploy (Environment Variables — Plaintext):**
| Variável | Valor |
| --- | --- |
| `NODE_VERSION` | `22` |
| `VITE_APP_TARGET` | `store` |
| `VITE_API_BASE_URL` | *(vazio — utiliza `/api/*` na própria origem)* |
| `VITE_STOREFRONT_URL` | `https://vass-acessorios.pages.dev` |

**Runtime / Pages Functions (Encrypted Secrets — NUNCA usar `VITE_`):**
| Segredo | Obrigatório | Finalidade |
| --- | --- | --- |
| `GEMINI_API_KEY` | Sim (para IA) | Copywriting, geração e análise de peças no VASS Creative Studio. |
| `APP_URL` | Recomendado | `https://vass-acessorios.pages.dev` |
| `HUGGINGFACE_API_KEY` | Opcional | Edição de imagens gratuita via Hugging Face Inference Router. |
| `CLOUDFLARE_ACCOUNT_ID` | Opcional | Workers AI (até 10.000 Neurons/dia gratuitos). |
| `CLOUDFLARE_API_TOKEN` | Opcional | Workers AI API Token. |
| `NVIDIA_API_KEY` | Opcional | Diagnóstico NVIDIA NIM. |
| `APMIX_API_KEY` | Opcional | Gateway comercial Apimix.ai (bloqueado por omissão). |

### B. Projeto `vass-acessorios-admin` (Painel Admin)

**Build & Deploy (Environment Variables — Plaintext):**
| Variável | Valor |
| --- | --- |
| `NODE_VERSION` | `22` |
| `VITE_APP_TARGET` | `admin` |
| `VITE_API_BASE_URL` | `https://vass-acessorios.pages.dev` |
| `VITE_STOREFRONT_URL` | `https://vass-acessorios.pages.dev` |

*(Não adicionar segredos de API no projeto administrativo; todas as chamadas autenticadas vão para `https://vass-acessorios.pages.dev/api/*`.)*

---

## 3. Configuração Obrigatória no Firebase Console

Para que o início de sessão Google e Email/Palavra-passe funcione nos dois endereços Cloudflare Pages:

1. Abrir **Firebase Console** → projeto **`gen-lang-client-0172401259`**.
2. Ir a **Authentication → Settings → Authorized domains → Add domain**.
3. Adicionar exatamente:
   - `vass-acessorios.pages.dev`
   - `vass-acessorios-admin.pages.dev`
4. Em **Storage**, ativar **Firebase Storage** (plano Spark gratuito) e aplicar `storage.rules` — obrigatório para carregamentos de imagem no Cloudflare Pages, pois o ambiente Edge não possui disco local persistente (`/uploads`).

---

## 4. Segredos no GitHub Actions (CI/CD Automático)

Para ativar `.github/workflows/deploy-cloudflare.yml`:
1. Criar o repositório **`vass-acessorios`** no GitHub e enviar o código (`main` para produção, branches como `develop`/`dev` ou PRs para pré-visualização).
2. No GitHub: **Settings → Secrets and variables → Actions → New repository secret**:
   - `CLOUDFLARE_ACCOUNT_ID`
   - `CLOUDFLARE_API_TOKEN` (token com permissão *Cloudflare Pages: Edit*)
3. Ao publicar na branch `main` ou `master`, o workflow executa lint, regras Firebase, testes OWASP, compila `dist-store` e `dist-admin` e implanta ambos os projetos.

---

## 5. Limites do Plano Gratuito (Orçamento 0 Kz)

- **Cloudflare Pages Free:** sites estáticos e largura de banda ilimitados; até **500 builds/mês**; 1 build concorrente.
- **Cloudflare Pages Functions Free:** até **100.000 pedidos/dia** e 10 ms de tempo de CPU por pedido (chamadas HTTP externas de IA e Firestore REST aguardam I/O sem consumir CPU contínuo).
- **Armazenamento de ficheiros:** em Cloudflare Pages o disco é efémero (`POST /api/media/upload` devolve HTTP `501`), devendo utilizar-se **Firebase Cloud Storage** ou URLs HTTPS externos nas Configurações da loja.
- **Firebase Spark Free:** Firestore (50.000 leituras, 20.000 escritas, 20.000 remoções/dia) + Authentication gratuito.
