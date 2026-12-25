# TradeMind — Public Launch Rules & Checklist

TradeMind stores people's trading and financial-related data. Treat the items below as **gates**: do not invite the public until every "Must" item is ticked.

## A. Security (Must)

- [ ] Only the Supabase **anon public key** is in `.env.local` / host variables. The `service_role` key is nowhere in the code, GitHub or hosting settings.
- [ ] `.env.local` is never uploaded to GitHub (check `.gitignore` includes `.env*` and `node_modules`).
- [ ] Row-level security is **ON** for every table (Supabase → Table Editor shows "RLS enabled"). Test: two accounts cannot see each other's data.
- [ ] Email confirmation is enabled in Supabase Authentication; minimum password length 10 (already enforced in the app).
- [ ] Supabase **Site URL** and **Redirect URLs** contain only your real domains.
- [ ] HTTPS is active (automatic on Vercel/Netlify). Security headers from `vercel.json` / `netlify.toml` are deployed (check at https://securityheaders.com).
- [ ] Turn on 2-factor authentication for your GitHub, Vercel/Netlify, Supabase and domain-registrar accounts.
- [ ] Enable rate limits / CAPTCHA for sign-up in Supabase Authentication to reduce bot sign-ups.
- [ ] Run `npm audit` and fix high-severity findings; repeat before each release.
- [ ] Have an independent person (ideally a security professional) review the SQL policies in `supabase/migrations/0001_init.sql` and `0002_notebook.sql` and try to read another user's data.
- [ ] No private data in URLs, console logs or analytics. If you add analytics or error tracking, configure it to exclude trade data.

## B. Data protection & legal (Must)

- [ ] Fill in every `[PLACEHOLDER]` in `docs/TERMS_OF_USE.md` and `docs/PRIVACY_POLICY.md`. The app already serves them at `/terms` and `/privacy`, links them in the footer and sign-up screen, and requires a consent checkbox at sign-up (version stored with the account). A yellow "Draft — not ready for public launch" banner shows on those pages until no placeholders remain — launch only when it is gone.
- [ ] When you change the legal text materially, bump `LEGAL_VERSION` in `src/lib/legal.ts` and notify users.
- [ ] Have a **qualified lawyer** review both documents for your country and your users' countries. They are templates, not legal advice.
- [ ] Check data-protection obligations that apply to you and your users, for example Nigeria's NDPA 2023 (registration with the NDPC may be required depending on scale), the EU/UK GDPR, or other local laws. Appoint a contact for privacy requests.
- [ ] Confirm you can honour: **data export**, **account deletion** (both built in), correction requests, and a stated retention period.
- [ ] Decide where data is stored (Supabase region) and say so in the Privacy Policy.
- [ ] Do not operate as a financial adviser, signal provider, broker or fund manager without the licences your country requires. Keep every "not financial advice / no signals / no orders" notice visible. Ask a lawyer whether any planned feature (e.g. coaching, AI commentary, copy-trading) changes your regulatory position.
- [ ] Coach access is opt-in only (already implemented). Keep it that way.

## C. Product honesty (Must)

- [ ] Keep these statements visible and true: TradeMind does not guarantee profit; past results do not predict future results; session protection works only inside TradeMind and cannot block broker orders; the discipline score is provisional and not scientifically validated; alerts are possibilities, not diagnoses; the Trading Doctor's 0–100 scores are an evidence index, not the probability of winning or losing; the Notebook records trades and never places orders.
- [ ] Do not call the Doctor a medical, psychological or financial diagnosis. Keep its caveats visible, and do not quote the research statistics in marketing without re-checking the sources in `docs/WHY_TRADERS_LOSE.md`.
- [ ] Never market with profit claims, testimonials about earnings, or "win more trades" promises.
- [ ] Label sample data as sample/unverified (already done).

## C2. Android app (Must, if you share the APK publicly)

- [ ] Change `appId` in `capacitor.config.ts` to one you own before publishing anywhere. It cannot change later.
- [ ] Do not share a *debug* APK widely; build a signed release for any public distribution (see `docs/ANDROID_APK_GUIDE.md`).
- [ ] Tell users that demo-mode data lives only on the phone and is deleted when the app is uninstalled.

## D. Reliability & operations (Should, before heavy use)

- [ ] Upgrade Supabase to a plan with **daily backups** and no auto-pause; test restoring a backup once.
- [ ] Set up uptime monitoring (e.g. UptimeRobot) and an error alert email.
- [ ] Keep a support email and respond to requests within a stated time.
- [ ] Write down an **incident plan**: who rotates keys, how users are told within the legal time limit (often 72 hours) if data is exposed.
- [ ] Add a status/known-issues note and a changelog.

## E. Quality (Should)

- [ ] `npm test` (98 tests) and `npm run build` pass on the exact version you deploy.
- [ ] Test on at least: Chrome, Safari (iPhone), Android Chrome, Firefox; light and dark mode; keyboard-only navigation; a screen reader quick check.
- [ ] Test CSV import with real exports from every platform you claim to support (MT4/MT5, cTrader, etc.). Add a platform to the "supported" list only after testing.
- [ ] Soft launch to 5–20 trusted traders first. Collect feedback, fix, then widen.

## F. Launch-day steps

1. Final deploy from the `main` branch; confirm environment variables.
2. Sign up with a brand-new email on the live site; confirm email, import a CSV, run a review, export data, delete the account.
3. Confirm Terms and Privacy links work and the sign-up screen requires agreement.
4. Announce to the small group first; monitor errors for 48 hours.
5. Only then promote publicly.

## G. Rules for you as the operator

- Collect the minimum data needed. Never sell user data. Never read a user's journal unless they asked for support and consented.
- Keep admin access to the database to as few people as possible; log who has it.
- Rotate keys immediately if one is ever exposed.
- Keep dependencies updated monthly.
- Announce material changes to the Terms or Privacy Policy before they take effect.
