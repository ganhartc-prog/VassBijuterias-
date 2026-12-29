/**
 * Verificação estrutural das regras de segurança Firestore e Firebase Storage
 * para a arquitetura separada (Loja Pública + Painel Admin Independente).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const firestoreRulesPath = path.resolve(process.cwd(), 'firestore.rules');
const storageRulesPath = path.resolve(process.cwd(), 'storage.rules');
const rulesText = fs.readFileSync(firestoreRulesPath, 'utf-8');
const storageRulesText = fs.readFileSync(storageRulesPath, 'utf-8');

// 1. Default-deny catch-all (Firestore & Storage)
assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
assert.match(storageRulesText, /match \/\{allPaths=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);

// 2. Verified email & explicit 3-admin allowlist gate
assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
for (const allowedEmail of [
  'rotaao.inc@gmail.com',
  'ameliaernesto55@gmail.com',
  'domingosfelisminoernesto@gmail.com',
]) {
  assert.ok(
    rulesText.includes(`'${allowedEmail}'`),
    `${allowedEmail} must be authorized in firestore.rules`,
  );
  assert.ok(
    storageRulesText.includes(`'${allowedEmail}'`),
    `${allowedEmail} must be authorized in storage.rules`,
  );
}
assert.match(rulesText, /request\.auth\.token\.email\.lower\(\) in \[/);
assert.ok(
  !rulesText.includes('fed.tech1002@gmail.com'),
  'fed.tech1002@gmail.com must NOT be authorized in firestore.rules',
);

assert.match(storageRulesText, /request\.auth\.token\.email_verified == true/);
assert.match(storageRulesText, /request\.auth\.token\.email\.lower\(\) in \[/);
assert.ok(!storageRulesText.includes('fed.tech1002@gmail.com'));
assert.match(storageRulesText, /allow create, update: if isVerifiedAdmin\(\)/);
assert.match(storageRulesText, /allow delete: if isVerifiedAdmin\(\)/);
assert.match(storageRulesText, /match \/vass-acessorios\/private\/\{fileName\}/);
assert.match(storageRulesText, /isValidImageFileName\(fileName\)/);

// 3. Path variable hardening & strict admin marker access
assert.match(rulesText, /function isValidId\(id\)/);
assert.match(rulesText, /match \/admins\/\{userId\}\s*\{\s*allow get: if isValidId\(userId\) && isAdmin\(\);/);

// 4. Strict validation helpers & server timestamps
for (const helper of [
  'isValidCategory',
  'isValidProduct',
  'isValidUser',
  'isValidAdminMarker',
  'isValidOrder',
  'isValidOrderItem',
  'isValidOrderHistory',
  'isValidStockMovement',
  'isValidCampaign',
  'isValidBrandAsset',
  'isValidBrandIdentityDraft',
  'isValidAiUsageLog',
  'isValidStudioConfig',
  'isValidStoreSettings',
  'isValidOrderCounter',
]) {
  assert.ok(rulesText.includes(`function ${helper}(`), `Missing helper: ${helper}`);
}

assert.match(rulesText, /incoming\(\)\.createdAt == request\.time/);
assert.match(rulesText, /incoming\(\)\.updatedAt == request\.time/);
assert.match(rulesText, /'pagamento_confirmado'/);
assert.match(rulesText, /'aguardando_pagamento'/);
assert.match(rulesText, /'aguardando_confirmacao'/);

// 5. Master Gate & Atomicity for Order Items and Order History
assert.match(rulesText, /getAfter\(\/databases\/\$\(database\)\/documents\/orders\/\$\(orderId\)\)/);

// 6. Query Enforcer for verified Orders list, Draft/Approval isolation & Atomic Counters
assert.match(
  rulesText,
  /allow list:\s*if isAdmin\(\) \|\| \(isVerifiedUser\(\) && resource\.data\.userId == request\.auth\.uid\)/,
);
assert.match(rulesText, /match \/stockMovements\/\{movementId\}/);
assert.match(rulesText, /incoming\(\)\.lastSeq == existing\(\)\.lastSeq \+ 1/);

// 7. Isolamento rascunho/aprovação/publicação (Identidade Visual & Biblioteca de Assets)
assert.match(
  rulesText,
  /match \/brandIdentityDraft\/\{draftId\}\s*\{\s*allow get: if isValidId\(draftId\) && isAdmin\(\);\s*allow list: if isAdmin\(\);/,
);
assert.match(
  rulesText,
  /match \/brandAssets\/\{assetId\}[\s\S]*existing\(\)\.status == 'approved' &&[\s\S]*existing\(\)\.publishedToStore == true/,
);
assert.match(
  rulesText,
  /match \/brandAssets\/\{assetId\}[\s\S]*resource\.data\.status == 'approved' &&[\s\S]*resource\.data\.publishedToStore == true/,
);
assert.match(rulesText, /'publishedHeroDesktopUrl'/);
assert.match(rulesText, /'publishedHeroMobileUrl'/);
assert.match(rulesText, /'publishedPromoBannerUrl'/);
assert.match(rulesText, /'publishedHeroSlides'/);
assert.match(rulesText, /'heroSlidesDraft'/);
assert.match(rulesText, /'publishedToProduct'/);
assert.match(rulesText, /'isOwnerSuggestion'/);
assert.match(rulesText, /'specialCollection'/);
assert.match(rulesText, /'ownerConfirmed'/);
assert.match(rulesText, /'pipelineStage'/);
assert.match(rulesText, /'originalImageUrl'/);
assert.match(rulesText, /'editedImageUrl'/);
assert.match(rulesText, /'compositionStyle'/);
assert.match(rulesText, /'isPrimaryProductPhoto'/);

// 8. Regras explícitas para Marketing Studio (aiUsageLogs, studioConfig, usage-YYYY-MM e campaigns)
assert.ok(rulesText.includes('function isValidStudioUsageCounter('), 'Missing helper: isValidStudioUsageCounter');
assert.match(
  rulesText,
  /match \/aiUsageLogs\/\{logId\}\s*\{[\s\S]*allow get: if isValidId\(logId\) && isAdmin\(\);[\s\S]*allow list: if isAdmin\(\);[\s\S]*allow create: if isAdmin\(\) &&[\s\S]*isValidAiUsageLog\(incoming\(\), logId\) &&[\s\S]*incoming\(\)\.performedByUid == request\.auth\.uid &&[\s\S]*incoming\(\)\.createdAt == request\.time;[\s\S]*allow update: if false;[\s\S]*allow delete: if false;/,
);
assert.match(
  rulesText,
  /match \/studioConfig\/\{configId\}\s*\{[\s\S]*allow get: if isValidId\(configId\) && isAdmin\(\);[\s\S]*allow list: if isAdmin\(\);[\s\S]*isValidStudioConfig\(incoming\(\), configId\)[\s\S]*isValidStudioUsageCounter\(incoming\(\), configId\) &&[\s\S]*incoming\(\)\.usedCount >= 0 && incoming\(\)\.usedCount <= 1[\s\S]*incoming\(\)\.usedCount == existing\(\)\.usedCount \+ 1[\s\S]*allow delete: if false;/,
);
assert.match(
  rulesText,
  /match \/campaigns\/\{campaignId\}\s*\{[\s\S]*allow get: if isValidId\(campaignId\) && isAdmin\(\);[\s\S]*allow list: if isAdmin\(\);[\s\S]*allow create: if isAdmin\(\) &&[\s\S]*allow update: if isAdmin\(\) &&[\s\S]*allow delete: if isAdmin\(\) && isValidId\(campaignId\);/,
);

// 9. Alinhamento por UID administrativo explícito + timestamps request.time/ISO com limite de tamanho
assert.ok(rulesText.includes('function isAuthorizedAdminUid('), 'Missing helper: isAuthorizedAdminUid');
assert.ok(
  rulesText.includes("'jedSHVAurPfx13YxcvazDzP2GQ22'"),
  'rotaao.inc@gmail.com UID must be explicitly allowlisted in firestore.rules',
);
assert.match(
  rulesText,
  /function isAuthorizedAdminUid\(\)\s*\{\s*return isSignedIn\(\) &&[\s\S]*request\.auth\.uid in \[[\s\S]*'jedSHVAurPfx13YxcvazDzP2GQ22'[\s\S]*\] &&[\s\S]*isAuthorizedAdminEmail\(\);/,
);
assert.ok(rulesText.includes('function isValidTimestampOrIso('), 'Missing helper: isValidTimestampOrIso');
assert.ok(rulesText.includes('function isIncomingTimestampOrIso('), 'Missing helper: isIncomingTimestampOrIso');
assert.match(rulesText, /val\.size\(\) >= 10 && val\.size\(\) <= 40/);

assert.ok(storageRulesText.includes('function isAuthorizedAdminUid('), 'Missing helper in storage.rules: isAuthorizedAdminUid');
assert.ok(
  storageRulesText.includes("'jedSHVAurPfx13YxcvazDzP2GQ22'"),
  'rotaao.inc@gmail.com UID must be synced in storage.rules',
);

console.log(
  'Regras Firestore e Storage validadas com sucesso (isolamento público/admin, allowlist dos 3 administradores e UID explícito).',
);
