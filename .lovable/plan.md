# VerifAI: sign-in, per-file credit pricing and SaaS plans

This builds on what already exists: sign-in, the credit history, Paddle test checkout, the admin console and team accounts. Nothing gets rebuilt. The model, how probabilities are worked out, report signing and the rule that uploads are never stored all stay the same.

## Your decisions
- Real analysis requires an account. Guests can still run the sample clip.
- Prices are shown in Taka, and the customer is charged in USD through Paddle (approximate conversion, clearly labeled).
- 10 welcome credits go to new accounts only, given once by the server after the email is verified.

## What you will get
1. **Sign-in pages**: /login, /signup, /forgot-password and /reset-password, with email and Google sign-in. Account settings get a password change. A profile menu links to Dashboard, Credits, Subscription, History, Billing, Settings and Log out.
2. **Sign-in prompt**: when a guest clicks Verify, a popup says "Create a free account to verify images and videos. Get 10 free credits." The website, the API and the extension all need an account and credits, checked by the server.
3. **Credits based on the file**: one pricing rule on the server, with its numbers editable in Admin.
   - Video: ceil(seconds / 10) × multiplier, where up to 720p = 1 and 1080p = 2. 2K and 4K stay hidden unless the model can handle them. There is an optional +1 credit for files over 15 MB.
   - Image: up to 2 MP = 1, up to 8 MP = 2, above that = 3. There is an optional +1 credit over 5 MB. Extreme aspect ratios get a warning or are rejected. Images are never stretched.
   - The existing limits stay: 25 MB and 30 s for video, 10 MB for images.
4. **Estimate before you verify**: a file info card shows the size, resolution, length or aspect ratio, credits needed and your balance before and after. The button reads "Verify Now — N Credits". If you don't have enough, you see Buy Credits and Upgrade Plan. If the server's price differs from the estimate, you are asked to confirm the new price, and you are never charged more without saying yes.
5. **Wallet**: credits are tracked by source (welcome, monthly, purchased, promo), each with its own expiry date. Credits that expire soonest are spent first. A failed check gives the credits back, and the same request can't charge you twice.
6. **Plans**: Free ৳0, Plus ৳299 per month (100 credits), Pro ৳999 per month (450 credits, marked as recommended) and Enterprise (Contact Sales). Credit packs: 50 for ৳199, 150 for ৳499 and 350 for ৳999. Pricing cards clearly say monthly, tax and renewal status. The current $9 plan and $5 pack are kept for anyone who already bought them, but no longer shown.
7. **Payments**: credits are added only after the payment provider confirms payment, with duplicate events ignored. You can cancel at the end of the billing period, upgrade, downgrade and see failed payments. Until live payments are approved, a clear "test mode" notice stays on.
8. **/dashboard**: summary cards plus Overview, Verify, Credits, History (date, type, resolution, length, credits, verdict, report link), Subscription, Billing and Settings.
9. **Admin additions**: user counts by plan, recurring revenue (one-time packs not included), failed checks and payments, suspending users, and editing all the pricing numbers.

## Technical details
- Migration: add `credit_allocations` (source, remaining, expires_at), `profiles.welcome_granted_at`, `suspended_at`, pricing rows in `app_settings`, plus `billing_plans` rows for plus/pro/packs. Update `reserve_credits` so it spends from allocations soonest-expiry-first with `FOR UPDATE`. `credit_balance()` stays a sum.
- `src/lib/pricingEngine.ts`: a pure function that takes rules and media info and returns the credit count, covered by tests. The server reads real dimensions and duration by probing the MP4/WebM headers (or image headers), and passes `confirmed_cost` along with the idempotency key.
- New Paddle test products in USD (equal to the Taka prices); `billing.ts` maps prices to credits. Monthly credits are granted on `transaction.completed`, using the subscription period as the key so they're never given twice.
- Turn on email and Google sign-in; update the AGENTS.md rule that says Analyze is login-free.

## Still needs you
Your legal seller name and Paddle approval before live payments; the USD amounts follow from an exchange rate you confirm.
