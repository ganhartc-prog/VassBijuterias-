# Security Summary

**Reviewed Files**: 31
**Issues Resolved**: 9

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Checkout Stock & Cap Bypass | `server.ts` | 91 | Duplicate `productId` entries in a checkout payload bypassed the 20-unit per-item limit and per-line stock checks (`15 + 15`). | High | Fixed | Added `aggregateAndValidateCheckoutPayload` to deduplicate and sum item quantities per product ID, enforce strict ID/payment/zone validation, and check stock against the aggregated total. |
| Missing API Rate Limiting | `server.ts` | 198 | Checkout, admin, media upload, and AI studio endpoints accepted unlimited rapid requests per client IP. | High | Fixed | Implemented sliding-window in-memory rate limiters on `/api/`, `/api/orders/checkout`, and administrative/AI prefixes returning HTTP `429` with `Retry-After`. |
| Image Upload Spoofing & Static Serving | `src/backend/mediaStorage.ts`, `src/backend/aiProviders/registry.ts`, `server.ts` | 16, 170, 255 | Media uploads checked only the `data:image/...;base64,` header without verifying binary file signatures or locking down `/uploads` static headers. | High | Fixed | Added binary magic-byte verification (JPEG, PNG, WebP) across upload and studio parsers and configured `dotfiles: 'deny'`, `X-Content-Type-Options: nosniff`, and a restrictive `Content-Security-Policy` sandbox on `/uploads`. |
| Missing Baseline HTTP Security Headers | `server.ts` | 244 | Express sent `X-Powered-By` and omitted standard browser hardening headers on storefront and API responses. | Medium | Fixed | Disabled `x-powered-by` and added `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, and immutable caching for hashed production assets. |
| Prompt Injection & Analysis Bounds | `src/backend/aiProviders/types.ts`, `src/backend/aiProviders/geminiAdapter.ts`, `src/backend/geminiMarketing.ts`, `server.ts` | 65, 51, 40, 1317 | Client-supplied `analysis` arrays and prompt parameters were interpolated unchecked into AI prompts and raw error messages lacked key redaction and timeouts. | Medium | Fixed | Added `sanitizeProductAnalysis`, `sanitizePromptInput`, `<dados_cenarios>`/`<dados_utilizador>` delimiters, API timeout guards, and `redactSensitiveErrorMessage`. |
| Disabled Account & Timeout Handling | `server.ts` | 206 | Token verification against Google Identity Toolkit had no request timeout and did not check `user.disabled === true`. | Medium | Fixed | Added `AbortSignal.timeout(8000)` and rejected disabled accounts in `verifyFirebaseBearerToken`. |
| Protocol-Relative & Credential URL Bypass | `src/utils/formatters.ts`, `src/components/HeroCinematicSlider.tsx` | 40, 29 | `isSafeMediaUrl` allowed `//` protocol-relative URLs and embedded credentials, and hero slide resolver accepted URLs without re-checking. | Medium | Fixed | Blocked `//`, `/\`, control chars, and `user:pass@` URLs in `isSafeMediaUrl` and validated all custom hero slide URLs against `isSafeMediaUrl` with safe local fallbacks. |
| Error Telemetry PII Exposure | `src/security/firestoreErrors.ts` | 29 | Client-side Firestore errors serialized user `email`, `uid`, and `providerInfo` into console output and thrown error JSON. | Low | Fixed | Replaced sensitive `authInfo` fields with minimal boolean `authContext` flags (`isAuthenticated`, `emailVerified`). |
| Firebase Storage Rule Filename & Draft Isolation | `storage.rules`, `src/services/storageService.ts` | 9, 19 | Public upload folder lacked strict filename/extension regex and a separate private prefix for unpublished studio files. | Medium | Needs Follow-Up | Added filename regex, null-safe admin check, and admin-only `/vass-acessorios/private/` match in `storage.rules` (requires manual `firebase deploy --only storage` outside AI Studio). |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Admin Authorization & Role Checks | `src/config/admins.ts`, `server.ts`, `firestore.rules` | Exclusively authorizes `rotaao.inc@gmail.com` with verified email (`email_verified == true`), checks authorization server-side via Firebase Identity Toolkit, and enforces Firestore default-deny rules (`ameliaernesto55@gmail.com` stays inactive). |
| Public Storefront vs Admin Separation | `src/router/routes.ts`, `src/App.tsx`, `src/layouts/BoutiqueLayout.tsx` | Public pages contain zero admin navigation or bundle code; `AdminPage` is lazy-loaded and `/admin/*` responses enforce `X-Robots-Tag: noindex, nofollow` and `Cache-Control: no-store`. |
| API Keys & AI Cost Controls | `.env.example`, `server.ts`, `src/backend/aiProviders/registry.ts` | All AI keys (`GEMINI_API_KEY`, NVIDIA, Hugging Face, Cloudflare, Apimix) remain strictly in server `process.env`; paid/unverified models stay locked unless explicitly enabled. |
| Server-Authoritative Pricing & Order Integrity | `server.ts`, `firestore.rules` | Order totals, delivery fees, sequential numbering, and stock movements execute inside server-side Firestore transactions; rules validate field allowlists, server `request.time`, and `getAfter` batch atomicity. |
| DOM & Link Safety | `src/utils/formatters.ts`, `src/components/SafeImage.tsx`, `src/` | Zero `dangerouslySetInnerHTML`, `eval`, or `innerHTML` sinks; WhatsApp links use `encodeURIComponent` strictly on `https://wa.me/244944002965`. |

## PoC Verification

### Checkout Duplicate Item Cap & Stock Bypass
#### Summary
| Field | Value |
|---|---|
| Issue Type | Business Logic / Quantity Limit Bypass |
| Impact | High |
| Affected File | `server.ts:91` |
| Test Scenario | `POST /api/orders/checkout` body containing `items: [{ productId: "colar-imperial", quantity: 15 }, { productId: "colar-imperial", quantity: 15 }]` |

#### How It Was Fixed
Checkout item validation now aggregates quantities per `productId` into a `Map<string, number>` before applying the 20-unit per-item ceiling and checking Firestore inventory.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Payload arrives at `/api/orders/checkout` and invokes `aggregateAndValidateCheckoutPayload` (`server.ts:285`). | Payload enters validator |
| 2 | Loop sums `15 + 15 = 30` under `colar-imperial` and hits `if (nextQty > 20)` (`server.ts:156`). | Rejected (`ok: false`) |
| 3 | Route immediately returns HTTP `400` with error JSON before opening any Firestore transaction. | **Handled Safely** |

#### Conclusion
**Fix Verified** — Split-line checkout requests cannot exceed the per-product maximum or order above available Firestore stock.

---

### Spoofed Script Payload Disguised as PNG Upload
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unrestricted File Upload Content Spoofing |
| Impact | High |
| Affected File | `src/backend/mediaStorage.ts:44` |
| Test Scenario | `data:image/png;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==` (`<script>alert(1)</script>`) |

#### How It Was Fixed
Both `saveBase64MediaFile` and `parseValidatedImageDataUrl` now inspect decoded binary bytes via `verifyImageMagicBytes` to match JPEG, PNG, or WebP signatures before writing to `/public/uploads` or sending to AI adapters.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Base64 data URL passes regex prefix check (`image/png`) and decodes to `Buffer` (`mediaStorage.ts:69`). | Buffer decoded |
| 2 | `verifyImageMagicBytes(buffer, mime)` checks PNG header `89 50 4E 47 0D 0A 1A 0A` (`mediaStorage.ts:22`). | Signature mismatch (`false`) |
| 3 | Throws `Assinatura binária da imagem inválida ou adulterada.` before `fs.writeFileSync`; `/uploads` also serves `X-Content-Type-Options: nosniff` and `CSP: sandbox`. | **Handled Safely** |

#### Conclusion
**Fix Verified** — Non-image payloads disguised with an image data URL MIME prefix are blocked prior to disk write or AI processing.

---

### Protocol-Relative URL & Hero Slider Injection
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe URL Handling |
| Impact | Medium |
| Affected File | `src/utils/formatters.ts:40` |
| Test Scenario | `//attacker.example/hero.jpg` or `https://user:pass@attacker.example/hero.jpg` in `publishedHeroSlides` |

#### How It Was Fixed
`isSafeMediaUrl` now rejects protocol-relative prefixes (`//`, `/\`), control characters, and embedded URL credentials, and `resolvePublishedHeroSlides` validates every image field before rendering.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unsafe hero config enters `resolvePublishedHeroSlides` (`HeroCinematicSlider.tsx:29`). | Slide parsed |
| 2 | `isSafeMediaUrl('//evil.example/hero.jpg')` hits `trimmed.startsWith('//')` (`formatters.ts:45`). | Returns `false` |
| 3 | Slider substitutes safe bundled `DEFAULT_HERO_SLIDES[0].desktopImageUrl` instead of external URL. | **Handled Safely** |

#### Conclusion
**Fix Verified** — Protocol-relative and credential-bearing URLs are rejected and replaced with verified local editorial assets.
