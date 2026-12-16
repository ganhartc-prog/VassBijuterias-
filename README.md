# VASS-ACESSÓRIOS — Elegância em cada detalhe

Boutique digital de bijuterias e acessórios femininos sediada na **Caála, província do Huambo, Angola**, construída com foco em orçamento inicial zero, segurança rigorosa no servidor e experiência editorial de luxo.

## Dados Oficiais da Marca

- **Nome comercial:** VASS-ACESSÓRIOS
- **Slogan:** Elegância em cada detalhe
- **Localização:** Caála, Huambo, Angola
- **Moeda:** Kwanza Angolano — `Kz` (`AOA`)
- **WhatsApp oficial:** `+244 944 002 965` (`https://wa.me/244944002965`, links diretos oficiais sem WhatsApp Business API)
- **Email comercial:** `ameliaernesto55@gmail.com`
- **Administrador exclusivo de testes ativo:** `rotaao.inc@gmail.com`
- **Métodos de pagamento suportados:** `Multicaixa Express` (comprovativo enviado via WhatsApp e conferência manual no painel) e `Dinheiro Físico`

## Principais Funcionalidades

### Loja Pública (Clientes)
- **Homepage Editorial** com *Hero Slider Cinematográfico* de 4 slides geridos a partir da base de dados (com fallback editorial incluído).
- **Catálogo e Pesquisa** por nome, descrição e categoria (`Brincos`, `Colares`, `Pulseiras`, `Anéis`, `Argolas`, `Conjuntos`).
- **Página Individual de Produto** com galeria, indicador de stock real e botão direto de pedido ou esclarecimento via WhatsApp.
- **Favoritos & Carrinho Persistente** com escolha de zona de entrega em Angola, cálculo de taxa em Kz, criação transacional de encomenda no servidor (`/api/orders/checkout`) e mensagem WhatsApp pré-preenchida.
- **Minha Conta** para clientes autenticados acompanharem o histórico de encomendas.
- **PWA Instalável & SEO Completo** com manifesto web, ícones `any` + `maskable`, página `offline.html`, `robots.txt`, `sitemap.xml` e dados estruturados `Schema.org JewelryStore`.

### Painel Administrativo Independente (`/admin`)
- Totalmente separado da interface pública (sem ligações ou menções visíveis na loja) e protegido por autenticação Firebase + lista centralizada de administradores + validação server-side.
- **13 secções organizadas:** Dashboard, Produtos, Categorias, Encomendas, Clientes, Stock, Pagamentos, Identidade Visual (rascunho privado antes da publicação), Marketing Studio IA (*VASS Creative Studio*), Biblioteca de Assets, Configurações (com exportação manual JSON), Gestão de Administradores e Segurança.

## Stack Técnica

- **Frontend & PWA:** React 19, TypeScript, Tailwind CSS v4, Motion (`motion/react`), Lucide Icons, `vite-plugin-pwa` e imagens editoriais otimizadas em **WebP** (com fallback `.jpg`)
- **Backend Híbrido (Node + Edge):**
  - Servidor Express (`server.ts` na porta `3000`) para desenvolvimento e execução Node.js no AI Studio
  - **Cloudflare Worker + Static Assets** (`/src/worker.ts` + `wrangler.toml`) partilhando exatamente a mesma lógica de negócio (`/src/backend/vassApiCore.ts`)
- **Autenticação & Base de Dados:** Firebase Authentication (Google Sign-In e Email/Palavra-passe) + Cloud Firestore (`ai-studio-a3fc82e3-79f4-4379-8923-37bb82e72ead`) + Firebase Storage opcional ou armazenamento local controlado em `/uploads` (Node)
- **IA Multimodal (Opcional / Servidor):** Google Gemini (`@google/genai`), com adaptadores adicionais controlados por chave no servidor (Hugging Face, Cloudflare Workers AI, NVIDIA NIM, Apimix.ai)

## Execução Local

```bash
npm install
npm run dev
```

O servidor fica disponível em `http://localhost:3000`.

## Validação e Builds (Unificado, Loja e Admin)

```bash
npm run lint
npm run lint:rules
npx tsx admin-access.test.ts
npx tsx firestore.rules.test.ts
npx tsx security-audit.test.ts
npm run build        # Build principal -> dist/ (AI Studio / Node e Cloudflare Worker vass-acessorios)
npm run build:store  # Build exclusivo Loja Pública -> dist-store/ (sem chunk AdminPage)
npm run build:admin  # Build exclusivo Painel Admin -> dist-admin/ (Worker separado vass-acessorios-admin)
npm run deploy       # Build + publicação em Cloudflare Workers (npx wrangler deploy)
```

## Índice de Documentação

- [Guia GitHub + Cloudflare Workers (Grátis)](./CLOUDFLARE_SETUP.md)
- [Arquitetura da Aplicação](./ARCHITECTURE.md)
- [Guia de Deployment e Produção](./DEPLOYMENT.md)
- [Configuração Firebase](./FIREBASE_SETUP.md)
- [Segurança e Auditoria](./SECURITY.md)
- [Fornecedores de IA e Custos](./AI_PROVIDERS.md)
- [Manual da Proprietária (Não Técnico)](./ADMIN_GUIDE.md)
- [Cópias de Segurança e Recuperação](./BACKUP_AND_RECOVERY.md)
- [Resolução de Problemas](./TROUBLESHOOTING.md)
- [Histórico de Versões](./CHANGELOG.md)
