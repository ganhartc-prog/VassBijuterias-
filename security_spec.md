# Security Specification — VASS-ACESSÓRIOS Firestore Rules

## 1. Data Invariants
1. **Identidade & RBAC**: Apenas utilizadores autenticados com email verificado (`email_verified == true`) podem registar perfis e encomendas. Nenhuma conta de cliente pode auto-atribuir `role: 'admin'` ou criar documentos em `/admins/{uid}`.
2. **Integridade de Encomendas**: Uma encomenda (`/orders/{orderId}`) pertence exclusivamente ao seu autor (`userId == request.auth.uid`) e nasce obrigatoriamente com `status: 'pendente'` e `createdAt == request.time`.
3. **Atomicidade de Itens**: Um item em `/orders/{orderId}/items/{itemId}` não pode existir sem o documento pai `/orders/{orderId}` pertencente ao mesmo `request.auth.uid` (validado via `getAfter` na criação em lote).
4. **Isolamento de PII**: Dados de contacto e morada em `/users/{userId}` e `/orders/{orderId}` só podem ser lidos pelo próprio dono (`isOwner`) ou por `isAdmin()`.
5. **Catálogo & Campanhas**: `/products`, `/categories`, `/storeSettings` e `/campaigns` só podem ser alterados por `isAdmin()`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on User Create**: `{ uid, displayName, email, phone, city, address, role: "customer", isAdmin: true, createdAt, updatedAt }` -> `PERMISSION_DENIED` (blocked by `hasOnly`).
2. **Self-Privilege Escalation on User Create**: `{ ..., role: "admin" }` -> `PERMISSION_DENIED` (`role == 'customer'` enforced).
3. **Role Mutation on User Update**: `{ role: "admin", updatedAt }` -> `PERMISSION_DENIED` (`affectedKeys().hasOnly` blocks `role`).
4. **Unverified Admin Email Spoof**: JWT with `email: "rotaao.inc@gmail.com"` and `email_verified: false` -> `PERMISSION_DENIED`.
5. **Order Identity Spoofing**: Creating order with `userId: "other-victim-uid"` -> `PERMISSION_DENIED`.
6. **Order Status Shortcutting on Create**: Creating order with `status: "entregue"` -> `PERMISSION_DENIED` (`status == 'pendente'` required on create).
7. **Terminal State Tampering**: Customer updating an order already in `status: "entregue"` -> `PERMISSION_DENIED`.
8. **Orphan Order Item Injection**: Creating `/orders/fake-order/items/item1` without parent order in batch -> `PERMISSION_DENIED` (`getAfter` fails).
9. **Path Variable ID Poisoning**: Creating `/orders/<1500-char-id>` or `/products/bad$id` -> `PERMISSION_DENIED` (`isValidId` fails).
10. **PII Blanket Read on Users/Orders**: Customer A calling `get(/users/customerB)` or `list(/orders)` without `where('userId', '==', uid)` -> `PERMISSION_DENIED`.
11. **Value Poisoning on Product**: Admin/attacker sending `priceAoa: -500` or `name: <5000 chars>` -> `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: Creating order with backdated `createdAt` != `request.time` -> `PERMISSION_DENIED`.
