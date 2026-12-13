# Configuração Firebase — VASS-ACESSÓRIOS

Este projeto utiliza uma única instância Firebase partilhada entre a loja pública e o painel administrativo.

## 1. Identificadores do Projeto

Os parâmetros públicos de cliente residem em `firebase-applet-config.json` (carregado por `src/config/firebase.ts` e `src/backend/firestoreRest.ts`):

- **Project ID:** `gen-lang-client-0172401259`
- **Firestore Database ID:** `ai-studio-a3fc82e3-79f4-4379-8923-37bb82e72ead`
- **Auth Domain:** `gen-lang-client-0172401259.firebaseapp.com`
- **Storage Bucket:** `gen-lang-client-0172401259.firebasestorage.app`

## 2. Métodos de Autenticação na Consola Firebase

Em **Firebase Console → Authentication → Sign-in method**, garantir que estão ativos:

1. **Google** (para clientes da boutique e login administrativo rápido).
2. **Email/Palavra-passe (Email/Password)** ativo e configurado, permitindo o acesso administrativo por palavra-passe e criação/recuperação segura da conta administrativa autorizada.

### Domínios Autorizados (Authorized domains)
Em **Authentication → Settings → Authorized domains**, confirmar que constam:
- `localhost`
- `gen-lang-client-0172401259.firebaseapp.com`
- Os domínios Run / AI Studio ativos do projeto (`ais-dev-...europe-west3.run.app` e `ais-pre-...europe-west3.run.app`).

## 3. Gestão de Administradores Autorizados

Durante a fase atual de validação e testes, o acesso administrativo é estritamente limitado a:
- **Email ativo:** `rotaao.inc@gmail.com` (`emailVerified === true` obrigatório)
- **Email da proprietária (reserva futura):** `ameliaernesto55@gmail.com` (`active: false` em `src/config/admins.ts` e comentado/desativado em `firestore.rules` e `storage.rules`)

### Passos para ativar a conta da proprietária no futuro
1. Editar `src/config/admins.ts` e alterar `active: true` na entrada `ameliaernesto55@gmail.com`.
2. Atualizar a função `isAdmin()` em `firestore.rules` e `storage.rules` para incluir `ameliaernesto55@gmail.com`.
3. Validar as regras localmente:
   ```bash
   npm run lint:rules
   npx tsx firestore.rules.test.ts
   npx tsx admin-access.test.ts
   ```
4. Publicar as novas regras:
   ```bash
   firebase deploy --only firestore:rules,storage
   ```

## 4. Plano Gratuito (Spark) e Quotas

- O projeto está dimensionado para operar no **plano gratuito Firebase Spark**, utilizando servidor local (`/uploads`) como armazenamento padrão de imagens (`storageProvider: "local_server"`), evitando custos desnecessários no Firebase Storage.
- Para evitar esgotamento de leituras gratuitas, o painel administrativo sincroniza sob pedido (botão *Sincronizar*) em vez de manter listeners em tempo real desnecessários em todas as coleções.
