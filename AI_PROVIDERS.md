# Fornecedores de Inteligência Artificial e Controlo de Custos — VASS-ACESSÓRIOS

O **VASS Creative Studio** (`/admin/marketing-studio`) funciona exclusivamente através de rotas autenticadas no servidor (`/api/studio/*` e `/api/marketing/*`), sem expor chaves API ao navegador e com bloqueio estrito contra custos inesperados.

## 1. Matriz Factual dos Adaptadores Implementados

| Fornecedor | Variável de Ambiente | Modelos / Funções Reais | Edição com Preservação da Peça | Modo de Custo & Estado |
| --- | --- | --- | --- | --- |
| **Google Gemini** | `GEMINI_API_KEY` | Análise Vision (`gemini-3.5-flash-lite`, fallback `gemini-2.5-flash-lite`), Copy Marketing (`gemini-3.5-flash-lite`, fallback `gemini-2.5-flash-lite`), Edição `gemini-3.1-flash-lite-image` | **Sim** (multimodal imagem + texto) | `free_quota_limited` (ativo se chave configurada; imagem pode depender de quota do projeto) |
| **Google Gemini (Alta Resolução)** | `GEMINI_API_KEY` | `gemini-nano-banana-3` | **Sim** | `paid_per_use` — **bloqueado** por omissão (`allowPaidProviders: false`) |
| **Hugging Face** | `HUGGINGFACE_API_KEY` | `black-forest-labs/FLUX.1-Kontext-dev`, `Qwen/Qwen-Image-Edit`, `Qwen/Qwen-Image-Edit-2509`, `Qwen/Qwen-Image-Edit-2511` | **Sim** | `free_quota_limited` (créditos mensais gratuitos limitados no HF Router) |
| **Hugging Face (Texto-Imagem)** | `HUGGINGFACE_API_KEY` | `black-forest-labs/FLUX.1-dev` | **Não** (recusado para edição) | `free_quota_limited` |
| **Cloudflare Workers AI** | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | `@cf/runwayml/stable-diffusion-v1-5-img2img` | **Sim** (img2img) | `free_tier` (até 10.000 Neurons gratuitos/dia) |
| **Cloudflare Workers AI (Experimental)** | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | `@cf/black-forest-labs/flux-2-klein-4b` | **Não** (não verificado) | `unverified` — **bloqueado** |
| **NVIDIA NIM** | `NVIDIA_API_KEY` | `stabilityai/stable-diffusion-3.5-large` (verificado apenas text-to-image), `black-forest-labs/flux.2-klein-4b` (`unverified`) | **Não** (apenas health check; edição recusada) | `free_quota_limited` / `unverified` |
| **Apimix.ai** | `APMIX_API_KEY` | `flux-2-klein-9b`, `flux-3-image-klein` | **Não** (apenas health check; edição recusada) | `paid_per_use` / `unverified` — **bloqueado** |

## 2. Política de Orçamento Zero

- **Sem fallback silencioso para modelos pagos:** Se um fornecedor gratuito devolver limite de quota (`402` / `RESOURCE_EXHAUSTED` / erro de saldo), a aplicação devolve erro claro e **nunca** comuta automaticamente para um modelo pago.
- **Controlo de Quota Mensal (`studioConfig/settings`):** Por omissão, o limite mensal é de **60 operações** (`monthlyLimit: 60`), tamanho máximo de imagem **5 MB** (`maxImageUploadMb: 5`) e `allowPaidProviders: false`.
- **Registo Auditável (`aiUsageLogs`):** Todas as análises, edições, gerações de texto e bloqueios por controlo de custos são gravados no Firestore com utilizador, duração e estado.

## 3. Segurança nos Prompts e Respostas

- Todas as fotografias enviadas ao estúdio são validadas por tamanho e **assinatura binária (magic bytes)** antes de serem encaminhadas para qualquer API externa.
- Campos descritivos vindos do utilizador são sanitizados e isolados dentro de blocos XML (`<dados_utilizador>`, `<dados_cenarios>`) para prevenir *prompt injection*.
- Erros externos são filtrados por `redactSensitiveErrorMessage()` para nunca expor chaves API em logs ou notificações.
