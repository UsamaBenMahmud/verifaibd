# VerifAI: live plans, teams, image check, extension drag-and-drop

## Assumptions (tell me if wrong)
- **Contact email:** usamabenmahmud@gmail.com becomes the public contact address on pricing, contact and footer.
- **Demo video and the two report links:** only you can provide these. I can't make them up. I'll create the two reports myself by running a real clip and a synthetic clip through the homepage. You check the verdicts, then I add the links. The demo video stays hidden until you send its link.
- **Hugging Face:** every video and image check already goes to your Space (aahsann/verifai-deepfake-detector) through our server. The user stays on VerifAI; we don't send them to the Hugging Face page. That keeps the privacy promise and the signed receipt.

## 1. Real usage on /status
- Run one real analysis on the homepage with the sample clip.
- Add a "Real usage" block to /status: analyses run, Likely Fake / Likely Real / Uncertain split, and pilot participants. The numbers come from the same totals the homepage uses. The block is hidden when there's no data, and the "Pilot phase" label stays until 20 analyses.

## 2. Image deepfake check
- Add an Image tab to the homepage analyzer and /analyze for JPG, PNG and WebP images up to 10 MB. Images go to the same Space, stay in memory only, and get the same consent step, report, receipt and delete flow.
- Images and videos get separate hourly limits. These live with the existing limit settings and get tests.

## 3. Extension drag-and-drop
- Update the extension so you can drag any image or video on a website onto a floating VerifAI drop zone. The extension sends the file to /v1/analyze with your API key and shows a result card: verdict, fake %, a link to the full report.
- Each site has to be turned on first (opt-in). Rebuild the zip and update the /extension guide.

## 4. Paid plans, checkout, billing
- Run the payment eligibility check, recommend one provider and ask you to confirm. Then turn on test mode.
- Create a monthly plan and credit packs. Prices are your call; I'll ask before creating them and won't invent numbers.
- Billing page in /account: current plan, credit balance, purchase history, cancel or manage the plan, and a refund policy, in English and Bangla.
- Paid purchases add credits to the existing credit history. Each change is listed on /changelog.
- Run a real test-mode purchase, then a paid API call that uses one credit. Then force a failed call and confirm the credit comes back.

## 5. Team accounts with a shared credit pool
- An organization owner creates a team, invites members by email and sets roles (owner, admin, member).
- Team credits come from the owner's purchases. Owners and admins can give credits to members, and each grant needs a reason that is saved in the history.
- API keys can charge the team pool. The team page shows usage per member.

## 6. Quality
- Test at 390px, in light and dark mode, in English and Bangla. Report anything that fails.

## Technical notes
- New tables: teams, team_members and team_invites, with role checks through a security-definer helper. The credit history gets an optional team_id. Every table gets grants and row-level security.
- Payment webhooks use a /api/public route and verify the signature before granting credits through grant_credits.
- Images stay in memory only and are never stored, in line with AGENTS.md. New rules go into AGENTS.md.
