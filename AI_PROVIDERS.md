# Fornecedores de Inteligência Artificial e Controlo de Custos — VASS-ACESSÓRIOS

O **VASS Creative Studio** (`/admin/marketing-studio`) funciona exclusivamente através de rotas autenticadas no servidor (`/api/studio/*` e `/api/marketing/*`), sem expor chaves API ao navegador e com bloqueio estrito contra custos inesperados (`allowPaidProviders: false`, 0 Kz, sem cartão nem planos pagos).

## 1. Matriz Factual dos Adaptadores Implementados

| Fornecedor | Variável de Ambiente | Modelos / Funções Reais (Allowlist Estrita) | Teto Diário Interno | Modo de Custo & Observações |
| --- | --- | --- | --- | --- |
| **Google Gemini (Visão & Copy)** | `GEMINI_API_KEY` | `gemini-3.5-flash-lite` (fallback gratuito `gemini-2.5-flash-lite` em 404/429/503) | `250/dia` | `free_tier` — 1.º da cadeia de Visão e Copy |
| **Z.ai (GLM Free)** | `ZAI_API_KEY` | Visão `glm-4.6v-flash`, Copy `glm-4.7-flash` (**apenas estes 2 modelos**) | `100/dia/modelo` | `free_tier` — endpoint `https://api.z.ai/api/paas/v4/chat/completions` |
| **Groq (Free Tier)** | `GROQ_API_KEY` | Visão `qwen/qwen3.8-27b`, Copy `openai/gpt-oss-120b` (**allowlist estrita**) | `100/dia/modelo` | `free_quota_limited` — OpenAI-compatível; health-check via `/models` (0 tokens) |
| **OpenRouter (`:free`)** | `OPENROUTER_API_KEY` | Visão `google/gemma-4-31b-it:free` (`nvidia/nemotron-3.5-super-vl:free`, `google/gemma-4-26b-a4b-it:free`), Copy `nvidia/nemotron-3-ultra-550b-a55b:free` (`google/gemma-4-31b-it:free`, `z-ai/glm-5.3:free`) — **proibido `openrouter/auto` e modelos pagos** | `50/dia` (conjunto) | `free_quota_limited` — health-check via `/models` (0 tokens) |
| **Bria v2** | `BRIA_API_TOKEN` | `bria/replace-background-v2` (preserva peça, substitui fundo; raw base64 + `sync: true`) | `5/dia` | `free_quota_limited` (~100 créditos finitos). HTTP `402`/pagamento exigido trata como indisponível sem cobrar e aciona fallback. Health-check **0 créditos** |
| **Clipdrop** | `CLIPDROP_API_KEY` | `clipdrop/replace-background-v1` (`x-api-key`, `multipart/form-data`) | `5/dia` | `free_quota_limited` (~100 créditos finitos; sem auto-top-up). Health-check **0 créditos** |
| **AI Horde** | `AIHORDE_API_KEY` | `stable_diffusion_inpainting` (**CreativeML Open RAIL-M**), `SDXL 1.0` (**CreativeML Open RAIL++-M**), `stable_diffusion` (**CreativeML Open RAIL-M**) — uso comercial permitido; `denoising_strength` travado em `0.15–0.35` | `40/dia/modelo` | `free_tier` (kudos, fila assíncrona com polling e timeout limitado). Inpainting só fundo quando há máscara + suporte `txt2img`. Health-check `/find_user` (**0 kudos**) |
| **Hugging Face** | `HUGGINGFACE_API_KEY` | `black-forest-labs/FLUX.1-Kontext-dev`, `Qwen/Qwen-Image-Edit*` | Limite mensal | `free_quota_limited` (último degrau gratuito na edição de fundo). `FLUX.1-dev` bloqueado para edição |
| **Cloudflare Workers AI** | Binding `env.AI` / `CLOUDFLARE_*` | `@cf/black-forest-labs/flux-2-klein-4b` (Free Tier 10.000 Neurons/dia) | Limite mensal | `free_tier` (NUNCA transferir `CLOUDFLARE_API_TOKEN` como secret extra se `env.AI` estiver ativo) |
| **Google Gemini Imagem** | `GEMINI_API_KEY` | `gemini-3.1-flash-lite-image` (sem quota gratuita — bloqueado sem billing) e `gemini-nano-banana-3` (`paid_per_use` bloqueado) | Bloqueado | Sem fallback pago |
| **NVIDIA NIM & Apimix.ai** | `NVIDIA_API_KEY` / `APMIX_API_KEY` | `stabilityai/stable-diffusion-3.5-large` (apenas t2i) / `apimix` (`paid_per_use`) | Bloqueado | Edição recusada ou paga bloqueada (`APMIX_API_KEY` nunca transferida) |

## 2. Cadeias de Fallback Automático (100% Gratuitas)

O fallback é acionado automaticamente em **chave ausente**, **teto diário atingido**, **HTTP `429` / `402` / `404`** ou **erro transitório `5xx`/timeout** — **NUNCA** comutando para modelos pagos (`allowPaidProviders: false`):

1. **Visão (`POST /api/studio/analyze`):**
   `Gemini` (`gemini-3.5-flash-lite` -> `gemini-2.5-flash-lite`) → `Z.ai` (`glm-4.6v-flash`) → `Groq` (`qwen/qwen3.8-27b`) → `OpenRouter` (`google/gemma-4-31b-it:free`).
2. **Copy / Texto (`POST /api/marketing/generate-copy`):**
   `Gemini` → `Z.ai` (`glm-4.7-flash`) → `Groq` (`openai/gpt-oss-120b`) → `OpenRouter` (`nvidia/nemotron-3-ultra-550b-a55b:free`).
3. **Edição de Fundo (`POST /api/studio/edit`):**
   `Bria` → `Clipdrop` → `AI Horde` (`stable_diffusion_inpainting` / `SDXL 1.0`) → `Hugging Face` (`black-forest-labs/FLUX.1-Kontext-dev`).

## 3. Política de Orçamento Zero & Quotas

- **Quota Mensal Global (`studioConfig/usage-YYYY-MM`):** Limite de **60 operações/mês** em modo **fail-closed** (`HTTP 503` se não puder confirmar/reservar).
- **Tetos Diários (`studioConfig/daily-YYYY-MM-DD`):** Contadores persistidos no Firestore para impedir exaustão de créditos finitos (Bria/Clipdrop `5/dia`, OpenRouter `50/dia`, Groq/Z.ai `100/dia/modelo`, AI Horde `40/dia`). Respostas HTTP `402` marcam o fornecedor como bloqueado no dia sem gerar cobranças.
- **Registo Auditável (`aiUsageLogs`):** Todas as chamadas, fallbacks, bloqueios e erros ficam registados no Firestore sem valores de chaves.
