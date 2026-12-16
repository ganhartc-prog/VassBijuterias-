# Histórico de Versões (Changelog) — VASS-ACESSÓRIOS

## [1.2.0] — Migração Definitiva para Cloudflare Workers + Static Assets (`workers.dev`)
### Alterado e Corrigido
- Corrigido o erro `Missing entry-point to Worker script or assets directory` ao executar `npx wrangler deploy`: removido o modelo Cloudflare Pages (`pages_build_output_dir` e `functions/api/[[path]].ts`) e configurado `wrangler.toml` para **Cloudflare Workers + Static Assets** (`main = "src/worker.ts"`, `compatibility_date = "2026-12-16"`, `workers_dev = true`, `assets.directory = "./dist"`, `not_found_handling = "single-page-application"`).
- Criado `src/worker.ts` servindo `/api/*` via `vassApiCore.ts` e aplicando cabeçalhos `X-Robots-Tag: noindex, nofollow`, `X-Frame-Options: DENY` e `Cache-Control: no-store` nas rotas `/admin*` e no Worker opcional `vass-acessorios-admin` (`wrangler.admin.toml`).
- Atualizada a política CORS em `vassApiCore.ts` para autorizar pedidos same-origin, Workers da mesma conta `<conta>.workers.dev` e URLs configuradas em ambiente, eliminando dependências de `pages.dev`.

## [1.1.0] — Otimização WebP, Split Builds e Núcleo Partilhado Edge/Node
### Adicionado e Otimizado
- Núcleo partilhado Edge/Node em `src/backend/vassApiCore.ts` e separação de alvos `unified`, `store` (`dist-store/`, sem chunk `AdminPage`) e `admin` (`dist-admin/`, `noindex, nofollow` + `Cache-Control: no-store`).
- Conversão das 28 fotografias editoriais para **WebP** (~88,7% redução total de peso em disco) com entrega via `<picture>` no `SafeImage.tsx` mantendo fallback automático `.jpg`.

## [1.0.0] — Preparação para Produção e Entrega Final
### Adicionado
- Suporte PWA completo (`vite-plugin-pwa`) com manifesto web, ícones `any` + `maskable`, ícone Apple Touch (`180x180`), página dedicada `offline.html`, indicador discreto de estado offline e botão de instalação na boutique.
- Proteção offline explícita no `CartDrawer`: bloqueia finalização de encomendas quando não existe ligação à internet.
- SEO completo em `index.html`, `public/robots.txt` (bloqueando `/admin` e `/api/`) e `public/sitemap.xml` (apenas rotas públicas), com atualização dinâmica de título e meta `robots` (`noindex, nofollow` no painel admin).
- Aliases de rotas públicas `/carrinho` e `/checkout` abrindo diretamente o painel lateral no respetivo passo.
- Ferramenta **Cópia de Segurança & Exportação Manual (JSON)** no separador **Configurações** do painel administrativo (zero custo).
- Pipeline de integração contínua em `.github/workflows/ci.yml` e documentação completa em 10 ficheiros Markdown.

## [0.9.0] — Auditoria de Cibersegurança, Pentest OWASP e Hardening
### Corrigido e Reforçado
- Proteção criptográfica de tokens e verificação administrativa obrigatória no servidor (`server.ts`).
- Prevenção de contornar limites de quantidade no checkout por agregação de linhas duplicadas.
- Validação binária de ficheiros por *magic bytes* e isolamento de cabeçalhos em `/uploads`.
- Sanitização de prompts contra *prompt injection* e redacção de segredos em logs de IA.
- Rate limiting diferenciador para API geral, rotas administrativas e checkout (`429 Retry-After`).
- Suite automatizada `security-audit.test.ts` e atualização de `storage.rules`.

## [0.8.0] — Hero Slider Cinematográfico & Separação Loja Pública / Painel Admin
### Adicionado
- Separação completa entre a interface pública da loja e o painel administrativo independente (`/admin`, `/admin/login`, `/admin/dashboard`) com 13 secções e lazy loading.
- Hero Slider Editorial com 4 slides configuráveis, camada de publicação Rascunho → Aprovação → Loja e fallback de imagens editoriais locais.
- Integração de VASS Creative Studio IA, Biblioteca de Assets e autenticação Firebase (Google + Email/Palavra-passe).
