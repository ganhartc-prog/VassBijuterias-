# Histórico de Versões (Changelog) — VASS-ACESSÓRIOS

## [1.1.0] — Engenharia GitHub + Cloudflare Pages (Plano Gratuito)
### Adicionado e Otimizado
- Núcleo partilhado Edge/Node em `src/backend/vassApiCore.ts` e função Cloudflare Pages Functions em `functions/api/[[path]].ts` para suportar `/api/*` em infraestrutura gratuita Cloudflare.
- Compilações separadas em `vite.config.ts` e `package.json`: `npm run build:store` (`dist-store/` para `vass-acessorios.pages.dev`, sem `AdminPage` no bundle) e `npm run build:admin` (`dist-admin/` para `vass-acessorios-admin.pages.dev`, `noindex, nofollow` + `Cache-Control: no-store`), mantendo `npm run build` (`dist/`) intacto para AI Studio/Node.
- Ficheiros `wrangler.toml`, `cloudflare/store/{_headers,_redirects}`, `cloudflare/admin/{_headers,_redirects}`, `.github/workflows/deploy-cloudflare.yml` e guia `CLOUDFLARE_SETUP.md`.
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
