# VerifAI credits, payments and admin — built in three phases

Real data only: any number with no data behind it stays hidden. Existing design, EN/বাং toggle, Hugging Face Space, signed receipts and process-and-delete stay as they are.

## Phase 1 — Accounts and credits (foundation)
- Email + Google sign-in. A signed-in user gets a free monthly credit grant once their email is verified. The public Analyze page still works without login, with a small daily limit.
- /account: profile, language, balance, usage history (report id, date, credits; never media), API keys, delete account.
- Append-only credit ledger. The balance is always calculated from the ledger; nobody can edit it directly.
- Reserve, then consume or refund automatically when the model fails or times out. All three steps are atomic and run only once per request.
- Credit rules (for example, 1 credit per analysis up to 30 s) are stored as editable settings, not in code.
- The Analyze page and /v1/analyze both use credits. The API returns X-Credits-Remaining and X-Credits-Cost headers, and HTTP 402 when credits run out. A credit counter shows in the navbar, the upload form says "This analysis costs 1 credit", and a banner appears at 20% balance.
- Simple workspaces with owner, admin and member roles that share one credit pool and API keys.
- Abuse checks: one free grant per verified email, a disposable-email blocklist, and per-user, per-key and per-IP limits. Flags are logged with no personal data.

## Phase 2 — Test-mode payments (built-in payments)
- Plans (Free, Pro monthly/yearly, Team/Newsroom, Enterprise "Contact us") and one-time credit packs. Every price is a DRAFT until you approve it in admin.
- /pricing: comparison table, monthly/yearly toggle, credit packs, FAQ, and a USD/BDT selector that uses a rate you set (with the date shown).
- Checkout runs through built-in payments in test mode only, with a test-mode banner and test card instructions. The webhook checks the signature, ignores repeated events, and grants credits only through the ledger.
- /account/billing: plan, renewal date, balance, buy credits, change or cancel (access lasts until the period ends), payment history, receipts.
- Subscription and refund terms added to /terms, plus a new /refund-policy page. No compliance claims.

## Phase 3 — Your new list
1. **/admin** (admin role only): plans and pricing editor with DRAFT/APPROVED status, credit rules editor, grant/revoke credits (a reason is required and goes into the ledger), refunds, user and workspace search. Also: revenue (labeled test or live), usage per day, overall verdict mix, cost per analysis (processing time × a cost-per-second you set), gross margin estimate, abuse flags, rate-limit events, and pilot leads with CSV export.
2. **Impact credits**: an application form for organizations (organization, use case, expected volume). Admin approves it and grants credits through the ledger. A new "Impact credits" section on /pricing.
3. **Referrals**: a personal link for each user. Both people get a bonus you set once the new user verifies their email and finishes one analysis. Bonuses have a per-user cap.
4. **Webhooks** on /developers: register a URL for analysis.completed and credits.low. Payloads are HMAC-signed, failed deliveries retry with increasing gaps, and a delivery log is shown.
5. **Usage on /account**: analyses per day chart, verdict mix, CSV export, usage per API key.
6. **/changelog** (public): includes every billing and credit change. /status stays.
7. **Quality**: Bangla and English text on pricing and billing. Tests at 390px in light and dark mode. A test confirms a failed analysis refunds the credit. Failures will be reported.

## What this needs from you
- Approval of the real prices in admin before anything goes live. Everything stays in test mode until then.
- The BDT exchange rate and the cost-per-second figure, entered in admin.
- SSLCOMMERZ is not included (you chose built-in payments).

## Technical details
- New tables: credit_ledger (unique idempotency_key), credit_rules, plans, workspaces, workspace_members, user_roles + has_role, abuse_flags, rate_limit_events, referrals, impact_applications, webhooks, webhook_deliveries, changelog_entries, app_settings. RLS and grants on every table; ledger writes happen only in SECURITY DEFINER functions (reserve_credits, consume_credits, refund_credits, grant_credits).
- runVerification is wrapped as reserve → analyze → consume, with refund on any thrown error. A unit test covers this.
- Webhook retries run from a pg_cron job that calls /api/public/webhook-tick (exponential backoff, max 6 attempts).
- Payments are enabled through the built-in payments tool, with the eligibility check first.
- Each phase is checked (typecheck, tests, Playwright at 390px in both themes and both languages) before the next one starts. AGENTS.md is updated.
