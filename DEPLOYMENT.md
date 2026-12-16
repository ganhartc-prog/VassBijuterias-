# Guia de Deployment e Produção — VASS-ACESSÓRIOS

Este guia descreve a colocação em produção preservando o orçamento inicial zero, a infraestrutura **Cloudflare Workers + Workers Static Assets (`workers.dev`)** e a separação entre loja pública e painel administrativo.

## 1. Endereços de Execução (AI Studio & Cloudflare Workers)

- **AI Studio (Desenvolvimento / Pré-visualização unificada):**
  - `https://ais-dev-z2scuw4kixwc7kvaizzahi-528042541265.europe-west3.run.app`
  - `https://ais-pre-z2scuw4kixwc7kvaizzahi-528042541265.europe-west3.run.app`
- **Cloudflare Workers + Static Assets (Alojamento Gratuito Destino):**
  - **Worker Principal (`wrangler.toml`):** `vass-acessorios` (`npm run build` → `dist/` + `src/worker.ts`) → `https://vass-acessorios.<seu-subdominio>.workers.dev`
  - **Worker Admin Independente (`wrangler.admin.toml`, opcional):** `vass-acessorios-admin` (`npm run build:admin` → `dist-admin/`) → `https://vass-acessorios-admin.<seu-subdominio>.workers.dev`
  - Consultar todos os detalhes passo a passo em [CLOUDFLARE_SETUP.md](./CLOUDFLARE_SETUP.md).

## 2. Pré-Requisitos de Ambiente

Variáveis de servidor (configurar nos **Secrets / Environment Variables**, nunca no código-fonte):

| Variável | Obrigatória | Finalidade |
| --- | --- | --- |
| `GEMINI_API_KEY` | Obrigatória para IA | Análise visual de peças, geração de copy e edição Gemini no VASS Creative Studio. |
| `APP_URL` | Recomendada | URL público atribuído à instância em execução (`run.app` ou `workers.dev`). |
| `HUGGINGFACE_API_KEY` | Opcional | Edição de imagens via Hugging Face Router (quota gratuita limitada). |
| `CLOUDFLARE_ACCOUNT_ID` e `CLOUDFLARE_API_TOKEN` | Opcional | Edição via Cloudflare Workers AI e deploy via Wrangler CLI. |
| `NVIDIA_API_KEY` | Opcional | Verificação de estado NVIDIA NIM (apenas texto-para-imagem; bloqueado para edição com preservação). |
| `APMIX_API_KEY` | Opcional | Gateway Apimix.ai (pago; bloqueado por omissão). |

## 3. Passos de Build e Arranque em Produção

1. Instalar dependências limpas:
   ```bash
   npm ci
   ```
2. Executar verificações obrigatórias de qualidade e segurança:
   ```bash
   npm run lint
   npm run lint:rules
   npx tsx admin-access.test.ts
   npx tsx firestore.rules.test.ts
   npx tsx security-audit.test.ts
   ```
3. Compilar conforme o alvo pretendido:
   - **Build Principal (`dist/` — Node.js / AI Studio & Cloudflare Worker):** `npm run build`
   - **Build Exclusivo Loja Pública (`dist-store/`):** `npm run build:store`
   - **Build Exclusivo Painel Admin (`dist-admin/`):** `VITE_API_BASE_URL=https://vass-acessorios.<seu-subdominio>.workers.dev npm run build:admin`
4. Publicar no Cloudflare Workers (`workers.dev`):
   ```bash
   npm run build
   npx wrangler deploy
   ```
   Ou via servidor Node.js na porta `3000` (AI Studio / self-hosted):
   ```bash
   NODE_ENV=production npm start
   ```

## 4. Deploy das Regras do Firebase

Sempre que alterar `firestore.rules` ou `storage.rules`:

```bash
firebase deploy --only firestore:rules,storage
```

> **Nota:** No ambiente AI Studio, `firestore.rules` pode ser publicado pela integração Firebase, mas `storage.rules` requer execução manual via Firebase CLI com permissão no projeto `gen-lang-client-0172401259`.

## 5. Verificações Pós-Deployment

- Confirmar `GET /api/health` devolve HTTP `200` com `status: "ok"`.
- Abrir `/` e verificar o carregamento dos 4 slides do Hero Slider, imagens das categorias e produtos em `Kz`.
- Verificar `GET /robots.txt` (`Disallow: /admin`) e `GET /sitemap.xml` (apenas rotas públicas).
- Verificar `/manifest.webmanifest` e instalação PWA no telemóvel.
- Aceder a `/admin/login` em janela anónima e confirmar que utilizadores não autenticados ou contas não autorizadas não conseguem aceder a `/admin/dashboard`.
