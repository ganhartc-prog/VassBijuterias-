# Segurança e Auditoria — VASS-ACESSÓRIOS

Este documento resume os controlos de segurança implementados após a auditoria OWASP Top 10 e os testes automatizados existentes.

## 1. Controlo de Acesso e Autorização (RBAC)

- **Verificação real de tokens JWT no backend (`server.ts`):** Todos os endpoints `/api/admin/*`, `/api/media/upload`, `/api/studio/*`, `/api/marketing/*` e `/api/orders/checkout` exigem `Authorization: Bearer <Firebase ID Token>`. O servidor valida a assinatura criptográfica e a expiração junto dos endpoints oficiais do Google Identity Toolkit / JWK, verificando `email_verified === true`.
- **Whitelist centralizada:** Apenas contas ativas em `src/config/admins.ts` (atualmente apenas `rotaao.inc@gmail.com`) passam na função `checkIsAdminUser()` e nas regras `firestore.rules` / `storage.rules`.
- **Proteção de rotas administrativas:** `/admin*` devolve sempre cabeçalhos HTTP `X-Robots-Tag: noindex, nofollow` e `Cache-Control: no-store`, e redireciona utilizadores sem sessão ou sem permissão para `/admin/login`.

## 2. Integridade Comercial e Anti-Tampering

- **Preços e stock autoritativos no servidor (`POST /api/orders/checkout`):** Totais enviados pelo navegador são descartados. O servidor lê os produtos e as taxas de entrega diretamente do Firestore dentro de transação e valida limites de quantidade (máximo 20 unidades por peça, com agregação de linhas duplicadas para impedir contornar o limite).
- **Métodos de pagamento restritos:** Apenas `multicaixa_express` e `dinheiro_fisico` são aceites. Comprovativos enviados por WhatsApp nunca aprovam pagamentos automaticamente — apenas a conferência manual no painel confirma o pagamento e reduz o stock uma única vez.
- **Bloqueio de checkout offline:** A interface recusa submissões quando `navigator.onLine === false`, impedindo encomendas sem validação de stock em tempo real.

## 3. Segurança de Ficheiros, URLs e Cabeçalhos HTTP

- **Uploads validados por Magic Bytes (`src/backend/mediaStorage.ts`):** O servidor verifica os bytes iniciais reais de PNG, JPEG e WebP (rejeitando HTML/SVG disfarçados ou nomes com *path traversal*).
- **Isolamento de `/uploads`:** Os ficheiros carregados são servidos com `X-Content-Type-Options: nosniff` e `Content-Security-Policy: default-src 'none'; img-src 'self'; sandbox`.
- **Validação estrita de URLs (`isSafeMediaUrl`):** Bloqueia `javascript:`, `data:text/html`, URLs protocol-relative (`//`), barras invertidas e credenciais embutidas (`user:pass@`).
- **Cabeçalhos de resposta (`server.ts`, `src/worker.ts` e `cloudflare/*/_headers`):** Remoção de `X-Powered-By`, adição de `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` restritiva, `Cross-Origin-Opener-Policy: same-origin-allow-popups` (compatível com popup Google Sign-In) e política CORS estrita para pedidos same-origin, Workers irmãos da mesma conta Cloudflare (`*.workers.dev`), URLs autorizadas em `APP_URL`/`STOREFRONT_URL`/`ADMIN_URL` e `http://localhost:3000`.
- **Rate Limiting:** Limitadores de janela deslizante separados para API geral, rotas sensíveis e checkout (`/api/orders/checkout`), devolvendo HTTP `429` com cabeçalho `Retry-After`.

## 4. Segurança de IA (Anti Prompt Injection & Controlo de Custos)

- **Sanitização e delimitação XML (`<dados_utilizador>`, `<dados_cenarios>`):** Campos de produto, nome do cenário e análise JSON são limpos de caracteres de controlo e delimitadores antes de integrarem qualquer prompt.
- **Redacção de segredos:** Mensagens de erro de fornecedores externos passam por `redactSensitiveErrorMessage()` antes de serem registadas ou exibidas, ocultando chaves API ou tokens Bearer.
- **Bloqueio de custos:** Modelos pagos (`paid_per_use`) e modelos não verificados (`unverified`) permanecem bloqueados no backend sempre que `allowPaidProviders === false`.

## 5. Suites de Verificação Contínua

- `npm run lint:rules` — Valida `firestore.rules` com `@firebase/eslint-plugin-security-rules`.
- `npx tsx admin-access.test.ts` — Valida isolamento público/admin, redirecionamentos, 401 em rotas protegidas e Hero Slider.
- `npx tsx firestore.rules.test.ts` — Valida leitura pública restrita, escrita bloqueada e privilégios administrativos nas regras.
- `npx tsx security-audit.test.ts` — Valida magic bytes, agregação de checkout, sanitização de prompts, rate limiting 429, headers HTTP e configuração PWA/SEO.
