# VerifAI international upgrade (brief 2)

## Assumptions (tell me if wrong)
- Space = `aahsann/verifai-deepfake-detector` (the one connected last turn); `[HF_SPACE_ID]` in the brief is filled with it.
- Analysis keeps running on the existing app server endpoint, not a separate Supabase Edge Function. Same security (token server-side only), but the video stays in memory and is never written to storage — stronger than upload-then-delete. The privacy ledger still records a real "media deleted at" timestamp.
- Training datasets on the Model page switch to the brief's list (DFDC, DiffusionFace, FaceForensics++, LAV-DF).

## 1. Design system
- Replace navy/cyan tokens in `src/styles.css` with the violet palette (dark default + light), verdict-only colors Real/Fake/Uncertain, 16px radius, 8px spacing.
- Fonts: Space Grotesk / Inter / Hind Siliguri via `<link>` in root head.
- Glass only on navbar and result card; subtle radial indigo-violet hero glow; reduced-motion respected.

## 2. Structure
- Navbar: Analyze, How it works, Results, Trust, Developers, Model, EN|বাং, theme, model status chip (Online / Waking up / Offline), "Open on Hugging Face".
- Routes kept/added: `/`, `/analyze` (replaces `/detect`, old URL redirects), `/report/$id` (replaces `/verify/$id`, redirect kept), `/trust`, `/developers`, `/model`.
- Removed: `/pricing`, `/architecture`, `/auth` UI not linked beyond developer console, all dead links. "How it works" and "Results" are home sections.
- Ctrl/Cmd+K command palette; "How to read this report" help drawer.

## 3. Analyze page
- Dropzone + picker + "Use a sample clip"; mp4/mov/webm; client checks 25 MB and 30 s with bilingual errors.
- Consent checkbox (existing consent record).
- Real stepper: Uploading → Waking up model → Extracting frames → Analyzing → Building report; elapsed timer, cancel (AbortController), retry on timeout/429/5xx/cold start.
- Rate limit 5 analyses/hour per IP hash, stored server-side.
- Mobile bottom action bar.

## 4. Report (inline + `/report/$id`)
- Stored per receipt: only fields the Space actually returns (normalized), hidden when absent.
- Blocks: verdict card with score ring + "Automated estimate, not proof"; analysis summary; frame timeline chart + suspicious frames (only if returned); signal breakdown (only returned signals); bilingual LLM explanation constrained to the numbers; next-steps checklist; limitations; PDF / JSON / copy link / QR; feedback Yes/No/Not sure stored by report id.
- Authenticity Receipt (existing Ed25519) + local-hash verification dropzone, labeled "tamper-evident signature, not a blockchain".
- Privacy ledger from real events.

## 5. Other pages
- Home: new hero copy + 2 buttons, 4-step how it works, 4 use-case cards, results stat cards with only the verified numbers, "What we are open about", footer with both model buttons.
- Developers: rename endpoint to `POST /v1/analyze` (keep `/v1/verify` as alias), curl/JS/Python, sample response.
- Model: model card, benchmark table incl. held-out Celeb-DF 70.37% and WildDeepfake 49.28%.
- Trust: processing, retention, subprocessors (Lovable Cloud/Supabase, Hugging Face, Google Gemini via Lovable AI), "designed in line with" wording.
- 3D deepfake visual kept, recolored to violet.

## Technical details
- DB migration: add `report jsonb`, `media_deleted_at` to receipts; new `report_feedback` and `analysis_rate_limits` tables (service-role only, RLS, grants). Reads through server functions.
- Space response normalizer in `detectApi.ts` maps the real Gradio output to the brief's shape; unknown fields omitted; raw output kept in JSON download.
- `/api/hf-status` health ping for the chip (cached ~60 s).
- QR via `qrcode` package; remove unused packages/components.
- Update `AGENTS.md`, tests for rate limit (5/hour) and normalizer.

## Verification
- One real upload end-to-end, one invalid-file error, one cold-start/timeout simulation; 390px and light/dark screenshots; build + vitest; final list of built / removed / not completed.
