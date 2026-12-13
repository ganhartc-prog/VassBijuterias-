# Cópias de Segurança e Recuperação — VASS-ACESSÓRIOS

Este documento define uma estratégia realista de salvaguarda com **orçamento inicial zero**.

## 1. Limitação Real do Plano Gratuito Firebase (Spark)

O plano gratuito Spark do Cloud Firestore **não inclui** exportações automáticas agendadas no servidor nem recuperação pontual (*Point-in-Time Recovery / PITR*). Esses recursos exigem o plano pago Blaze e Cloud Storage com faturação ativa.

Para manter custo zero sem ficar sem cópias de segurança, o projeto utiliza exportação manual direta pelo painel administrativo e cópia local das imagens.

## 2. Exportação Manual no Painel Administrativo (Recomendado Semanalmente)

1. Aceda a `/admin/configuracoes` com uma conta de administrador autorizada.
2. Na secção **Cópia de Segurança & Exportação Manual**, clique em **Exportar Backup Completo (JSON)**.
3. O navegador transfere imediatamente um ficheiro `vass-acessorios-backup-AAAA-MM-DD.json` contendo:
   - Configurações oficiais da loja (`storeSettings`)
   - Todas as categorias (`categories`)
   - Todos os produtos e preços (`products`)
   - Todas as encomendas (`orders`)
   - Todo o histórico de movimentações de stock (`stockMovements`)

Guarde uma cópia fora do computador principal (ex.: Google Drive gratuito ou disco externo).

## 3. Cópia das Fotografias de Produtos (`/uploads` e `src/assets`)

- O ficheiro JSON exportado guarda os endereços (`imageUrl`, `galleryUrls`) das fotografias, mas não inclui os binários das imagens.
- Copie periodicamente a pasta `public/uploads/` do servidor para o mesmo local seguro onde guarda o ficheiro JSON.
- As imagens editoriais base em `src/assets/images/` já fazem parte do código-fonte versionado em Git.

## 4. Procedimento de Recuperação

1. **Recuperação do código e imagens editoriais:** clonar o repositório Git e repor a pasta `public/uploads/`.
2. **Reposição de emergência do catálogo base:** caso o Firestore esteja vazio, um administrador autenticado pode clicar em **Inicializar Catálogo Base** no topo do painel (`/admin/dashboard`) para restaurar categorias, peças iniciais e definições oficiais da boutique.
3. **Recuperação completa a partir de backup JSON:** utilizar os dados do ficheiro `vass-acessorios-backup-AAAA-MM-DD.json` para recriar ou corrigir documentos nas coleções `storeSettings`, `categories`, `products`, `orders` e `stockMovements` via script Node autenticado ou Consola Firebase.
4. **Regras de segurança:** após qualquer reposição de projeto Firebase, executar:
   ```bash
   npm run lint:rules
   firebase deploy --only firestore:rules,storage
   ```
