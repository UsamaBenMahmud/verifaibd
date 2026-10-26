# VerifAI audit and fix (no new features)

Design, colors, EN/বাং toggle, backend and Hugging Face Space stay as they are.

## 1. Consistency
- One upload limit everywhere: 25 MB, 30 s, MP4/MOV/WebM. Today the developer API allows 50 MB and says "Max 50MB"; it will use the same limit and the same bilingual message as the Analyze page. The Developers docs will read the limit from the shared constant.
- Model status chip: never stuck on "Checking". The health check times out after 8 s, the result is cached for 60 s on the server, and a failed or slow check shows Offline / Waking up.
- Check every internal link, anchor and external link (Playwright crawl), fix broken ones, remove dead code, unused components and unused packages. The old /detect and /verify links keep forwarding.

## 2. Report quality
- Confirm the report shows, only when the data exists: verdict (Likely Real / Likely Fake / Uncertain), score, frames analyzed, processing time, model version, EN and Bangla explanation, privacy ledger with the real deletion time, and the receipt with in-browser file check.
- The signed receipt will record the same three verdicts as the report (today it records only Real/Fake).
- Add an "Explain this score" drawer: what the score means, what Uncertain (40–60%) means, why it is not proof.

## 3. Security
- API keys: already stored only as a hash; confirm the key is shown once at creation and never again.
- Replace the shared public sandbox key with per-visitor sandbox keys that expire after 1 hour, issued from the Developers page; the old public key stops working.
- Review row-level access on every table and report the result.
- Uploads: videos are never stored (kept in memory only), so there are no upload links to sign; the plan states this instead of adding storage. Server checks for type and size stay; duration is checked in the browser and the server rejects files over the limit.
- Remove personal data (IPs, emails, file names) from server logs.
- Add security headers (CSP, X-Content-Type-Options, Referrer-Policy, frame protection) and /.well-known/security.txt.

## 4. Legal and trust pages
New /privacy, /terms, /responsible-use (bans harassment, non-consensual use, and presenting a verdict as legal proof) and /contact, in plain EN and Bangla, linked in the footer. Wording "designed in line with data-minimization principles"; no compliance claims. The contact page will use a placeholder email until you give the real one.

## 5. SEO and performance
- Unique title, description and canonical link per page.
- A unique 1200x630 share image per main page (Home, Analyze, Trust, Developers, Model, and the 4 legal pages), generated to match the current look.
- sitemap.xml, robots.txt, SoftwareApplication JSON-LD on Home.
- Lazy-loaded images with fixed sizes, the 3D scene loaded after the page shows, to avoid layout shift. Run Lighthouse on mobile and report the real score (90+ is the target, not promised).

## 6. Wrap-up
Update tests (shared upload limit, sandbox key expiry, three-verdict receipt), AGENTS.md, and give you a full list of every change.

## Technical details
- `apiLimits.ts` gains `API_MAX_BYTES = WEB_MAX_BYTES`, `uploadLimitMessage()`; `/v1/analyze` and `/v1/verify` share one handler module.
- New `sandbox_keys` table (hash, expires_at), service-role only; `createSandboxKey` server fn with per-IP-hash rate limit.
- Headers added in `src/server.ts` response wrapper; CSP allows self, fonts, the backend and the HF Space.
- Sitemap via router-derived generator; robots.txt in `public/`.
- `canonicalPayload` stays backward compatible: verdict field accepts the new labels, old receipts still verify.
