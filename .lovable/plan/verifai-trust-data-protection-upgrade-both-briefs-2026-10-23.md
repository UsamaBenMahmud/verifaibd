# VerifAI — Trust & Data Protection upgrade (both briefs)

Positioning: "Privacy-preserving deepfake defense for sovereign digital identity." Name, navy/cyan look, EN|বাং, backend and the existing detection call stay. Only working features ship; anything unbuilt is labeled "Planned".

## Pages
```text
/              Hero, Use cases (4 cards), How it works, Results, Sovereignty roadmap (Planned)
/detect        Consent card -> upload -> result + privacy ledger + receipt link
/verify/$id    Signed receipt, "Signature valid" badge, local file-hash match, JSON download, QR
/trust         Data table, Principles ("designed in line with"), subprocessors, known limitations
/developers    Sign-in console: create/revoke API keys, docs (curl/JS/Python), Try-it sandbox
/pricing       Citizen / Pilot / Enterprise (no prices) + pilot waitlist form
/architecture  Diagram client -> server -> inference -> signer -> DB (hash only), notes, Planned tags
/model         Model card with the given metrics + Kaggle button
/auth          Sign-in, used only by /developers
```
Navbar: Demo, Trust Center, Developers, Pricing, Model, EN|বাং, light/dark toggle. Footer: Architecture, Model Card, Trust Center, Kaggle, "VerifAI · Team JUSTNova · International AI Builders Congress".

## Privacy features
1. Process-and-delete: the analysis endpoint stops keeping the uploaded file (today it saves to the "uploads" bucket with a 24h link). File is hashed (SHA-256), sent to the model, and any temporary copy is deleted in a finally block. Old saved analysis rows with media links stop being written; only hash, verdict, score, model version, timestamps are stored.
2. Receipts: new table with id, media_sha256, verdict, score, model_version, created_at, signature, key_id, plus real event timestamps (consent, analyzed, deleted, signed). Signed with Ed25519 on the server; private key held as a generated secret; public key served at /.well-known/verifai-keys.json. Browser verifies with WebCrypto. Label: "Tamper-evident digital signature. Not a blockchain."
3. Consent: bilingual card with required checkbox before upload; stores a consent record (purpose, retention text, language, time) with no personal data, linked to the receipt. "Delete my receipt" uses a one-time delete token kept only in the visitor's browser.
4. Privacy ledger timeline built from the stored timestamps.

## Developer API
- POST /v1/verify with `x-api-key` header, multipart file; returns verdict, score, model_version, receipt_id, receipt_url.
- Keys stored hashed, shown once, revocable; per-key rate limit (e.g. 30/hour) tracked in the database.
- Try-it sandbox uses a shared test key with a stricter limit.

## Polish
Bento grid, glass cards, single cyan accent (coral only for Fake), fade/slide on scroll respecting reduced motion, light/dark toggle, full EN/বাং strings, visible focus states, skeletons and friendly errors on the demo, favicon, generated OG image, unique titles/descriptions per page.

## Removed
Any remaining section not listed above (Problem/Limitations/Team blocks on home fold into /model and /trust), the HF test endpoint from public view, and the old "analyses" media-URL storage.

## Technical details
- Server logic uses TanStack server routes/functions (not edge functions), consistent with the project; Ed25519 via WebCrypto in the Worker runtime.
- /v1/verify and /.well-known are server routes; API-key check happens inside the handler.
- Migrations: verification_receipts, consent_records, api_keys, api_usage, pilot_waitlist, with grants + RLS (public read of receipts by id; keys owner-only).
- Google + email sign-in for the console only.
- Tests: signature round-trip, key rate limit, hash match.
- Final check: one real demo run, verify page match/mismatch, signature badge, one API call; report failures.

## Possible blockers
- The model service is a free Hugging Face Space and may be asleep/slow during testing.
- "Lighthouse 90+" will be aimed for, not guaranteed.
