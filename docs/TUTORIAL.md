# TradeMind — Written Tutorial (from zip file to live website and phone app)

This guide assumes you have only the zip file and no technical background. Follow the parts in order. Each part ends with a "You should now see…" line so you know it worked.

---

## Part 1 — Install the tools (about 15 minutes)

1. **Unzip** `trademind.zip`. You get a folder named `trademind`.
2. **Install Node.js**: go to https://nodejs.org, download the **LTS** version, and install it with the default options.
3. (Optional) Install **VS Code** from https://code.visualstudio.com. It lets you look at the files.
4. **Open a terminal inside the folder**
   - Windows: open the `trademind` folder, click the address bar, type `cmd`, press Enter.
   - Mac: right-click the `trademind` folder → *New Terminal at Folder*.
5. Check it worked: type `node -v` and press Enter.

You should now see a version number such as `v22.x.x`.

## Part 2 — Run the app on your own computer (about 5 minutes)

```bash
npm install
npm run dev
```

Open the link it prints (normally http://localhost:5173).
Click **Continue in demo mode**, then **Load sample data**.

You should now see the dashboard with charts, alerts and a discipline score. In demo mode all data stays inside your browser — nobody else can see it, and it is lost if you clear browser data.

To stop the app press `Ctrl + C` in the terminal.

## Part 3 — Create the real database and logins (Supabase) (about 15 minutes)

1. Go to https://supabase.com and sign up (free plan is enough to start).
2. Click **New project**. Choose a name, a region close to your users, and a strong database password. **Save that password** somewhere safe.
3. When the project is ready, open **SQL Editor → New query**.
4. Open the file `supabase/migrations/0001_init.sql` from the zip, copy **everything**, paste it into the editor and click **Run**. Then do the same with `supabase/migrations/0002_notebook.sql` (this adds the Trade Notebook). Run them in that order.
5. Open **Project Settings → API** and copy two things:
   - **Project URL**
   - **anon public key**
6. ⚠️ Never put the `service_role` key anywhere in this project, in GitHub, or in a website setting. It bypasses all privacy rules.

You should now see tables (trades, trading plans, reviews, etc.) under **Table Editor**.

## Part 4 — Connect the app to Supabase (about 5 minutes)

1. In the `trademind` folder, make a copy of `.env.example` and name the copy `.env.local`.
2. Open `.env.local` and fill it in:

```
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

3. In the terminal press `Ctrl + C`, then run `npm run dev` again.
4. Open the app. You now see **real sign-up and login** instead of demo mode.
5. Create an account (password of at least 10 characters). Check your email for the confirmation link if Supabase asks for one.
6. Add a trade or import a CSV. Confirm it appears in Supabase under **Table Editor → trades**.

## Part 5 — Check everything before publishing (about 3 minutes)

```bash
npm test
npm run build
```

- `npm test` should report **98 passed**.
- `npm run build` should finish with "built in …s" and creates a `dist` folder. `dist` *is* the finished website.

If anything shows red errors, copy the message and ask for help before continuing.

## Part 6 — Put it online as a website (about 20 minutes)

The zip already contains the files hosting needs: `vercel.json` (page refresh fix + security headers), `netlify.toml` and `public/_redirects` (same for Netlify).

1. Create a free account at https://github.com and make a **New repository** (set it to *Private*).
2. Upload the project files. **Do not upload** `.env.local` or the `node_modules` folder. (Easiest: install GitHub Desktop, add the folder, press *Publish repository*.)
3. Create a free account at https://vercel.com (or https://netlify.com) and choose **Add New → Project**. Import your GitHub repository.
4. Keep the detected settings: build command `npm run build`, output folder `dist`.
5. Under **Environment Variables** add the same two values from Part 4: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
6. Click **Deploy**. After about a minute you get a live address such as `https://trademind-yourname.vercel.app`.

You should now see your sign-in page on the live address.

## Part 7 — Allow logins on the live address

1. In Supabase open **Authentication → URL Configuration**.
2. Set **Site URL** to your live address.
3. Add the same address under **Redirect URLs** (also add `http://localhost:5173` if you still develop locally).
4. Test privacy: sign up with a second email address on the live site and confirm it **cannot** see the first account's trades.

Without this part, confirmation and password-reset emails will point to the wrong place.

## Part 8 — Use it like a phone app (installable web app)

The zip includes a web-app manifest, icons and a service worker, so the site is installable.

- **Android (Chrome):** open the live site → menu (⋮) → *Install app* / *Add to Home screen*.
- **iPhone (Safari):** open the live site → Share button → *Add to Home Screen*.
- **Desktop (Chrome/Edge):** click the install icon in the address bar.

It then opens full-screen with its own icon. The service worker only stores the app's own files so it opens quickly; it never stores your trades or any database traffic.

## Part 9 — Optional: your own domain

1. Buy a domain from a registrar (Namecheap, Cloudflare, Google Domains successors, etc.).
2. In Vercel open **Settings → Domains**, add the domain and follow the DNS instructions (usually two records at your registrar).
3. Go back to Supabase **Authentication → URL Configuration** and replace/add the new domain.
4. Wait up to a few hours for DNS to update. HTTPS is added automatically.

## Part 10 — Make an Android APK you can install on your phone

The project already contains an Android app wrapper (made with **Capacitor**). Full steps are in `docs/ANDROID_APK_GUIDE.md`. The short version: put the project on GitHub, open **Actions → Build Android APK → Run workflow**, download the `.apk` from the finished run, copy it to your phone and open it.

For store listings (not needed for installing on your own phone):

- Google Play: one-time developer fee (about US$25).
- Apple App Store: Apple Developer Program (about US$99/year) and a Mac with Xcode.
- Stores review apps. Because TradeMind handles financial-related data, prepare a privacy policy URL (see `docs/PRIVACY_POLICY.md`) and clear text that TradeMind gives no trading signals and places no orders.

---

## Part 11 — How to use TradeMind day to day

| Page | What to do there |
|---|---|
| **Settings → Trading plan** | Do this first. Set starting balance, max trades per day/session, max daily loss, risk per trade, planned sessions, cooldown, your own checklist questions and score weights. Every change is logged. |
| **Import** | Upload a CSV from your platform. Map the columns, review the preview, fix or skip bad rows, then confirm. Duplicates are detected and skipped; the original rows are kept for audit. |
| **Trading Doctor** | Your check-up. Upload a CSV (or paste rows, or use your journal), answer the 15-question questionnaire, and get a health score, a 0–100 score for each of the 15 behaviors, vitals (win rate vs break-even, expectancy, drawdown, risk per trade), prescriptions and a 7-day plan. Uploaded files are analysed in your browser and not saved unless you choose to. |
| **Notebook** | Write the trade down *before* the result is known: why you are taking it, stop, target, size. Take the trade on your own platform. When it ends, press **Close trade**, enter the exit and profit/loss, and it becomes a normal journal trade with your plan attached. TradeMind never connects to your broker. |
| **Trade Journal** | Add trades by hand, tag them (e.g. FOMO, revenge), mark whether you followed your plan, optionally record how you felt. Imported rows are marked verified; manual ones are not. |
| **Dashboard** | Net P&L, win rate, profit factor, drawdown, expectancy, discipline score, daily risk used, equity curve, weekly summary, biggest improvement opportunity. Filter by date, account, instrument, strategy, session. |
| **Performance** | Break results down by instrument, setup, session, weekday, risk size and rule compliance. Small-sample warnings tell you when numbers are not reliable. |
| **Behavior Lab** | See alerts with evidence, confidence and suggested action. Confirm, correct or dismiss each. The *Rule-following lab* compares rule-following and rule-breaking trades (correlation, not proof of cause). |
| **Discipline Coach** | *Pre-trade checkpoint* before each entry; *Session protection* for limits, voluntary lock and an override log; *Rules & goals* summary. |
| **Reports** | Pick a day for the post-session review: trades taken, rules followed/broken, alerts, avoidable mistakes, best trade, process vs result, and one goal for next session. |
| **Settings → Account** | Theme (light/dark/automatic), coach access, export all data, delete account. |

### CSV tips
- First row must be column names. Dates should include time. If dates look like 03/04/2025, pick the correct day/month order in the import screen.
- Include a ticket/order ID column if your platform has one — it makes duplicate detection exact.
- Partial closes of one position are merged using the position ID.

### Important limits (also shown in the app)
- Session protection works only inside TradeMind. It cannot stop or cancel orders at your broker.
- The discipline score is a provisional self-improvement aid, not scientifically validated.
- Alerts are possibilities, not diagnoses. TradeMind never guesses emotions from profit/loss.
- Past results do not predict future results. TradeMind gives no trade signals or financial advice.

## Part 11b — Fill in the legal pages before launch

The site serves **Terms of Use** at `/terms` and **Privacy Policy** at `/privacy`, linked from the footer and the sign-up form (which requires a consent checkbox). Their text comes from `docs/TERMS_OF_USE.md` and `docs/PRIVACY_POLICY.md`.

1. Open each file and replace every `[PLACEHOLDER]` (company name, address, support email, country, dates…).
2. Have a lawyer review them.
3. Redeploy. The yellow "Draft — not ready for public launch" banner on those pages disappears once no placeholders are left.

## Part 12 — Updating and backing up

- To change the app later, edit the code, push to GitHub, and Vercel redeploys automatically.
- Supabase free projects can pause when unused for a while; paid plans add daily backups. Before real users arrive, upgrade and enable backups.
- Users can export their data any time under *Settings → Account*.

## Troubleshooting

| Problem | Fix |
|---|---|
| `npm` or `node` is "not recognized" | Reinstall Node.js, then close and reopen the terminal. |
| Page shows 404 after refresh online | Make sure `vercel.json` (Vercel) or `public/_redirects` / `netlify.toml` (Netlify) was uploaded. |
| Still see demo mode after adding keys | The file must be named exactly `.env.local`; restart `npm run dev`. On the host, add the two variables and redeploy. |
| Confirmation email link goes to localhost | Fix **Site URL** in Supabase (Part 7). |
| "Row-level security" or permission error | Re-run `0001_init.sql` in the SQL editor on a fresh project. |
| Old version shows after an update | Close the installed app and reopen, or reload twice; the service worker updates in the background. |
