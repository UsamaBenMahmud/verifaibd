# Add pricing, pilots, use cases, trust and company pages

Only real data. Anything unknown is marked "Planned" or "Contact us". Same colors, EN/বাং toggle on every new page. Analysis and backend stay as they are.

## New pages
1. **/pricing**: Citizen (free, fair use), Pilot (free for approved NGOs, newsrooms and universities), Enterprise API (charged per check, "Contact us"). A table compares limits, API access, receipts, support and SLA ("Planned"). No prices shown. Limits come from the same settings the app already uses.
2. **/use-cases**: eKYC, government e-services, newsrooms and fact-checkers, citizens. Each one covers the problem, where VerifAI fits, what the user sees, and honest limits. Ends with a pilot timeline: week 1 integration, weeks 2–3 testing, week 4 review.
3. **/architecture**: a diagram of the flow: browser → app server → Hugging Face Space → receipt signer → database (hash only). It also shows the offline teacher-distillation pipeline. Each part is labeled Live or Planned. A short section explains why the 17.9M-parameter student is cheap to run: about 8.7x smaller and about 24.7x less GPU time than the four teachers.
4. **/roadmap**: Live (web demo, API, signed receipts, Trust Center). Next (browser extension beta, face-cropped input, multi-seed evaluation). Later (on-device inference, federated fraud signals, zero-knowledge selective disclosure, more languages).
5. **/status**: current model health, uptime for the last 30 days from stored checks, and the current model version with a changelog. Until checks have built up, it shows "Collecting data since <date>".
6. **/about**: the team (Syed Azmul Hasan, Md. Ahsan Khan, Usama Ben Mahmud), Jashore University of Science and Technology, the mission, and "Why Bangla-first". No advisors or partners are listed.
7. **/admin/leads** (admins only, sign-in required): a table of pilot leads and review requests, with CSV export.

## Additions to existing pages
- **Pilot waitlist form** on Pricing and Use cases: name, organization, type, use case, email and a consent tick. It checks the input, saves the lead and shows an on-screen confirmation. Email confirmation is not included because sending email needs a verified email domain; it can be added later.
- **Report page**:
  - "Request human review": an optional email that creates a ticket for an analyst.
  - "Embed this result": a copyable HTML badge reading "Checked by VerifAI: Likely Real/Likely Fake/Uncertain · date · Automated estimate". It links to the report.
- **Home**: a "Pilot phase" block showing analyses run and the verdict split from real receipts, totals only. With fewer than 20 analyses it shows only "Pilot phase".
- **Navbar**: Analyze, Use cases, Pricing, Developers, Model, and a More menu (Architecture, Roadmap, Status, About, Trust). Mobile gets the same items in the slide-out menu. The quick-navigation palette and footer are updated to match.

## Technical details
- Database migration:
  - Add `org_type` and `consent_at` to `pilot_waitlist`. Add an admin SELECT policy using `is_admin`; it stays insert-only for the public.
  - New `review_requests` table (report_id, optional email, status, created_at). The public can only insert; admins can read and update. Grants follow RLS.
  - New `health_checks` table (ok, latency_ms, checked_at), service-role only.
- Health checks: a new `/api/public/health-tick` route pings the Space and stores the result, protected by a secret header. pg_cron calls it every 10 minutes. The status page reads uptime through a server function that returns only totals.
- Impact stats: a server function counts rows in `verification_receipts` by verdict and returns only totals, with the 20-analysis threshold applied on the server.
- Admin page: lives under the signed-in area and checks `is_admin` through the user's own session.
- Every new route gets its own head(), `staticData.sitemap` and translations. The changelog is a static list in code.
- Tests: the stats threshold (fewer than 20 analyses shows "Pilot phase"), the badge text always says "Automated estimate", and waitlist validation.
