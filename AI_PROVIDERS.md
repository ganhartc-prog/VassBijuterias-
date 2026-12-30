# Fornecedores de Inteligência Artificial e Controlo de Custos — VASS-ACESSÓRIOS

O **VASS Creative Studio** (`/admin/marketing-studio`) funciona exclusivamente através de rotas autenticadas no servidor (`/api/studio/*` e `/api/marketing/*`), sem expor chaves API ao navegador e com bloqueio estrito contra custos inesperados (`allowPaidProviders: false`, 0 Kz, sem cartão nem planos pagos).

## 1. Matriz Factual dos Adaptadores Implementados

### 1.1. Novos Substitutos Gratuitos (Prioridade Atual)

| Fornecedor | Variável de Ambiente | Estado Secret Worker | Modelos / Endpoints Verificados (Allowlist Estrita) | Teto Diário Interno | Health-Check & Observações |
| --- | --- | --- | --- | --- | --- |
| **Pixelcut** | `PIXELCUT_API_KEY` | **SET** | `pixelcut/generate-background-v1` (`POST https://api.developer.pixelcut.ai/v1/generate-background`), `pixelcut/remove-background-v1` (`POST https://api.developer.pixelcut.ai/v1/remove-background`) | `5/dia` (partilhado) | 50 créditos iniciais (remover fundo 2 cr, uso comercial). Validação local (**0 créditos**); descarga imediata para `data:` URL. |
| **Pollinations (Quest)** | `POLLINATIONS_API_KEY` | **SET** | Edição: `black-forest-labs/flux.1-kontext-pro` ($0.03), `black-forest-labs/flux.2-klein-4b` ($0.005); só txt2img: `black-forest-labs/flux.1-schnell` ($0.002). Endpoint `POST https://gen.pollinations.ai/v1/images/edits`. **`paid_only=true` bloqueado.** | `20/dia` (partilhado) | Orçamento $1 / saldo Quest $0,25. Health-check via `GET /account/key` (**0 pollen**). |
| **Requesty** | `REQUESTY_API_KEY` | **Em falta** (Turnstile) | `google/gemma-4-31b-it` (visão & copy PT). Endpoint `https://router.requesty.ai/v1/chat/completions`. | `100/dia` | Free tier 200/dia, 20 RPM. Health-check via `/v1/models` (**0 tokens**). |
| **OVHcloud AI Endpoints** | *(sem secret — anónimo)* | **Ativo sem chave** | Visão `qwen3-vl-30b-a3b`, Copy PT `Qwen3.5-9B`. Endpoint `https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions`. | `40/dia/modelo` | Catálogo público confirmado; rate-limiter interno **2 req/min/modelo** (HTTP `429` aciona fallback). Health-check via `/v1/models` (**0 tokens**). |
| **WaveSpeed** | `WAVESPEED_API_KEY` | **Em falta** (Turnstile) | `wavespeed-ai/flux-kontext-dev-ultra-fast` ($0.02), `wavespeed-ai/flux-kontext-dev` ($0.025), `wavespeed-ai/flux-kontext-pro` ($0.04). Endpoint `https://api.wavespeed.ai/api/v3/*` + polling `/predictions/{id}/result`. | `5/dia` (partilhado) | $1 elegíveis sem cartão. Validação local (**0 créditos**); descarga imediata para `data:` URL. |
| **PiAPI** | `PIAPI_API_KEY` | **SET** | `Qubico/flux1-dev-advanced` (`task_type: "kontext"`, $0.02). Endpoint `POST https://api.piapi.ai/api/v1/task` (`X-API-Key`) + polling `/task/{task_id}`. | `5/dia` | $0,50 créditos iniciais. Validação local (**0 créditos**); descarga imediata para `data:` URL. |

### 1.2. Provedores Existentes (Mantidos Intactos)

| Fornecedor | Variável de Ambiente | Modelos / Funções Reais (Allowlist Estrita) | Teto Diário Interno | Modo de Custo & Observações |
| --- | --- | --- | --- | --- |
| **Google Gemini (Visão & Copy)** | `GEMINI_API_KEY` | `gemini-3.5-flash-lite` (fallback gratuito `gemini-2.5-flash-lite` em 404/429/503) | `250/dia` | `free_tier` |
| **Z.ai (GLM Free)** | `ZAI_API_KEY` | Visão `glm-4.6v-flash`, Copy `glm-4.7-flash` (**apenas estes 2 modelos**) | `100/dia/modelo` | `free_tier` — `thinking: { type: 'disabled' }` no `glm-4.7-flash` |
| **Groq (Free Tier)** | `GROQ_API_KEY` | Visão `qwen/qwen3.8-27b`, Copy `openai/gpt-oss-120b` | `100/dia/modelo` | `free_quota_limited` (pendente verificação email) |
| **OpenRouter (`:free`)** | `OPENROUTER_API_KEY` | Visão `google/gemma-4-31b-it:free`, Copy `nvidia/nemotron-3-ultra-550b-a55b:free` (**proibido `openrouter/auto`**) | `50/dia` (conjunto) | `free_quota_limited` (signup bloqueado por rede) |
| **Bria v2** | `BRIA_API_TOKEN` | `bria/replace-background-v2` (selecionável manualmente) | `5/dia` | `free_quota_limited` — bloqueada por exigir cartão; fora da cadeia automática principal |
| **Clipdrop** | `CLIPDROP_API_KEY` | `clipdrop/replace-background-v1` (selecionável manualmente) | `5/dia` | `free_quota_limited` — pendente; fora da cadeia automática principal |
| **AI Horde** | `AIHORDE_API_KEY` | `stable_diffusion_inpainting` (Open RAIL-M), `SDXL 1.0` (Open RAIL++-M), `stable_diffusion` | `40/dia/modelo` | `free_tier` (kudos, denoising `0.15–0.35`, health-check `/find_user` 0 kudos) |
| **Hugging Face** | `HUGGINGFACE_API_KEY` | `black-forest-labs/FLUX.1-Kontext-dev`, `Qwen/Qwen-Image-Edit*` | Limite mensal | `free_quota_limited` |
| **Cloudflare Workers AI** | Binding `env.AI` / `CLOUDFLARE_*` | `@cf/black-forest-labs/flux-2-klein-4b` (10.000 Neurons/dia) | Limite mensal | `free_tier` |
| **Google Gemini Imagem** | `GEMINI_API_KEY` | `gemini-3.1-flash-lite-image` / `gemini-nano-banana-3` | Bloqueado | Sem fallback pago |
| **NVIDIA NIM & Apimix.ai** | `NVIDIA_API_KEY` / `APMIX_API_KEY` | `stabilityai/stable-diffusion-3.5-large` (apenas t2i) / `apimix` (`paid_per_use`) | Bloqueado | Edição recusada ou paga bloqueada |

## 2. Cadeias de Fallback Automático (100% Gratuitas)

O fallback é acionado automaticamente em **chave ausente**, **teto diário atingido**, **HTTP `402` / `403` / `404` / `429`** ou **erro transitório `5xx`/timeout** — **NUNCA** comutando para modelos pagos (`allowPaidProviders: false`):

1. **Visão (`POST /api/studio/analyze`):**
   `Requesty` (`google/gemma-4-31b-it`) → `OVH` (`qwen3-vl-30b-a3b`, anónimo 2/min) → `Gemini` (`gemini-3.5-flash-lite` → `gemini-2.5-flash-lite`) → `Z.ai` (`glm-4.6v-flash`) → `Groq` (`qwen/qwen3.8-27b`) → `OpenRouter` (`google/gemma-4-31b-it:free`).
2. **Copy / Texto (`POST /api/marketing/generate-copy`):**
   `Requesty` (`google/gemma-4-31b-it`) → `OVH` (`Qwen3.5-9B`, anónimo 2/min) → `Gemini` → `Z.ai` (`glm-4.7-flash`) → `Groq` (`openai/gpt-oss-120b`) → `OpenRouter` (`nvidia/nemotron-3-ultra-550b-a55b:free`).
3. **Edição de Fundo (`POST /api/studio/edit`):**
   `Pixelcut` (`pixelcut/generate-background-v1`) → `Pollinations` (`black-forest-labs/flux.1-kontext-pro` → `black-forest-labs/flux.2-klein-4b`) → `WaveSpeed` (`wavespeed-ai/flux-kontext-dev-ultra-fast`) → `PiAPI` (`Qubico/flux1-dev-advanced:kontext`) → `AI Horde` (`stable_diffusion_inpainting` / `SDXL 1.0`) → `Hugging Face` (`black-forest-labs/FLUX.1-Kontext-dev`).

## 3. Política de Orçamento Zero, Persistência & Quotas

- **Quota Mensal Global (`studioConfig/usage-YYYY-MM`):** Limite de **60 operações/mês** em modo **fail-closed** (`HTTP 503` se não puder confirmar/reservar).
- **Tetos Diários (`studioConfig/daily-YYYY-MM-DD`):** Contadores persistidos no Firestore (`Pixelcut 5/dia`, `Pollinations 20/dia`, `Requesty 100/dia`, `OVH 40/dia/modelo`, `WaveSpeed 5/dia`, `PiAPI 5/dia`, `Bria/Clipdrop 5/dia`, `OpenRouter 50/dia`, `Groq/Z.ai 100/dia/modelo`, `AI Horde 40/dia`). Respostas HTTP `402` marcam o fornecedor como bloqueado no dia sem gerar cobranças.
- **Armazenamento Imediato:** URLs temporárias devolvidas por Pixelcut, Pollinations, WaveSpeed e PiAPI são descarregadas de imediato no servidor (com allowlist HTTPS) e convertidas para `data:<mime>;base64,...`, mantendo a validação visual humana obrigatória antes de publicar.
- **Registo Auditável (`aiUsageLogs`):** Todas as chamadas, fallbacks, bloqueios e erros ficam registados no Firestore sem valores de chaves.
