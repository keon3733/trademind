# Email code + "I am not a robot" setup

## 1. Email shows a 6-digit code (Supabase dashboard, ~2 minutes)
1. Supabase → your project → **Authentication → Emails → Templates → Confirm signup**.
2. Subject: `Your Trade Doctor code: {{ .Token }}`
3. Body: paste the contents of `docs/email-templates/confirm-signup.html`.
4. Save. The key part is `{{ .Token }}` (the code). Do not use `{{ .ConfirmationURL }}`; that is the link version.
5. Authentication → Sign In / Providers → Email: keep **Confirm email** ON. Optionally set **Email OTP length** to 6 and expiry to 3600.

## 2. Robot check (Cloudflare Turnstile, free)
1. dash.cloudflare.com → Turnstile → **Add site**. Hostnames: your Vercel domain (e.g. `trademind-keon3733-2672s-projects.vercel.app`) and `localhost`. For the Android app also add `localhost`. Widget mode: Managed. Copy the **Site key** and **Secret key**.
2. Supabase → **Authentication → Attack Protection → Enable CAPTCHA protection** → provider Turnstile → paste the **Secret key** there (never into the app or GitHub).
3. Put the **Site key** (public) in the build: Vercel env var `VITE_TURNSTILE_SITE_KEY`, and in GitHub → repo Settings → Secrets and variables → Actions → Variables → `VITE_TURNSTILE_SITE_KEY` for the APK build.
4. Turn Supabase CAPTCHA ON only after the app version containing the widget is deployed, otherwise old builds fail sign-in.

## 3. If the code email still does not arrive
Brevo → Transactional → Logs. Delivered = check spam. Blocked/deferred = the sender address must be verified in Brevo (Senders, Domains & Dedicated IPs). The Supabase "Sender email" must be that verified address.
