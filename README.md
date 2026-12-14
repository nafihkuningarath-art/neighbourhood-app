# Pazhanchana Care

A private website + installable phone app where families register their house and family members,
and committee admins approve, search and manage everything.

**Built with:** Next.js 16 (website) · Supabase (login + database, Mumbai region) · Vercel (hosting)

---

## What's inside

| Who | Can do |
|---|---|
| **Anyone** | See the welcome page, register (needs the secret neighbourhood code), log in |
| **Waiting (pending) user** | Only sees "Waiting for approval". Cannot see or add anything |
| **Approved resident** | Add/edit their own house, add/edit/remove their own family members, change name/password |
| **Admin** | Approve/reject registrations, search all houses and people, edit any record, turn accounts on/off, make admins, reset passwords, delete accounts, change neighbourhood code, download Excel, see activity log |

**Sahai — the AI assistant**

- A chat assistant (with its own mascot) built into PJ Care for residents and admins
- Helps people during registration: explains the neighbourhood code, guides them step by step through the sign-up form, and answers common questions so they don't get stuck
- Helps residents day-to-day: where to update family details, check status, general app help
- Helps admins get quick answers while reviewing requests
- Runs on fast free-tier AI (Groq, Cerebras, with Gemini as backup) — no paid AI key needed

**Privacy protections**
- Neighbourhood code needed to register + admin approval before anyone sees anything
- Residents see **only their own family**. This is enforced inside the database (Row Level Security), not just the screens
- Every add/edit/delete, every admin view of a house, and every Excel download is recorded in the activity log
- Auto logout after 30 minutes of no use
- Pages are hidden from Google (noindex), and security headers are on
- Passwords are hashed by Supabase. Nobody (not even admins) can read them

---

## Setup (one time, about 30 minutes)

### Step 1: Create the Supabase project
1. Go to [supabase.com](https://supabase.com) → **New project**
2. Region: **South Asia (Mumbai)**. Use a strong database password and save it somewhere safe
3. Wait 2 minutes for it to be ready

### Step 2: Create the database
1. In Supabase, open **SQL Editor** → **New query**
2. Open the file `supabase/setup.sql`, copy everything, paste it, click **Run** (only once)
3. Set your own neighbourhood code (capital letters, at least 6 characters):
   ```sql
   update public.app_settings set invite_code = 'VLM-2026-RAIN' where id = 1;
   ```

### Step 3: Supabase login settings
1. **Authentication → Sign In / Providers → Email**: keep Email **ON**, turn **"Confirm email" OFF**, click Save
   (we log in with mobile numbers, so no emails are ever sent)
2. **Authentication → URL Configuration**: set **Site URL** to your website address (e.g. `https://pazhanchanacare.in`)

### Step 4: Run it on your laptop
```bash
npm install
cp .env.example .env.local
```
Open `.env.local` and fill in the values from **Supabase → Project Settings → API Keys**:
- `NEXT_PUBLIC_SUPABASE_URL` → Project URL
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` → Publishable key (`sb_publishable_…`)
- `SUPABASE_SECRET_KEY` → Secret key (`sb_secret_…`). **Never share this or put it on GitHub**
- `AUTH_EMAIL_DOMAIN` → a subdomain of a domain the committee owns (e.g. `login.pazhanchanacare.in`), with **no email inbox set up on it**.
  The website will not log anyone in until this is set. **Never change it after people register**

(If your project shows "anon" and "service_role" keys instead, use anon for the publishable key and service_role for the secret key.)

Then:
```bash
npm run dev
```
Open http://localhost:3000

### Step 5: Make the first admin
1. Register your dad's account on the website (use the neighbourhood code)
2. In Supabase **SQL Editor**, run (use his mobile with 91 in front, no spaces):
   ```sql
   update public.profiles
      set role = 'admin', status = 'approved', approved_at = now()
    where mobile = '919876543210';
   ```
3. Log out and log in again. He now sees the Admin dashboard. From now on, he approves everyone else from the app.

### Step 6: Put it on the internet (Vercel)
1. Push this folder to a **private** GitHub repository
2. [vercel.com](https://vercel.com) → **Add New → Project** → pick the repository
3. Under **Environment Variables**, add the same values as your `.env.local`
4. Click **Deploy**
5. **Settings → Domains** → add your domain (e.g. `pazhanchanacare.in`) and follow the DNS steps
6. Update the Supabase **Site URL** (Step 3) to this domain

---

## Before launch: safety checklist
- [ ] Turn on **2-step login (2FA)** for the Supabase, Vercel and GitHub accounts
- [ ] Supabase → **Advisors → Security Advisor**: should show no errors
- [ ] Test with 2 phones: resident A must **not** see resident B's family
- [ ] Change the neighbourhood code from the default
- [ ] Never turn on magic link or email OTP login. Only connect a custom SMTP email service if AUTH_EMAIL_DOMAIN is on our own domain.
- [ ] We stay on the **FREE** Supabase plan. The free plan pauses after 7 days of no use, but the daily keep-alive job (`vercel.json` → `/api/keepalive`) stops the project pausing. Check `CRON_SECRET` is set in Vercel
- [ ] The free plan has no backups we can download. **Every week an admin must download the Excel backup** (Settings → Download all data) and store it safely (not on WhatsApp)
- [ ] The accounts should be in the committee's own email. Add the developer as a team member, not the owner

## How residents install the app
- **Android (Chrome):** open the website → tap **"Install the app"** on the home page (or menu ⋮ → **Add to Home screen**)
- **iPhone (Safari):** open the website → tap **Share** → **Add to Home Screen**

## Useful commands
| Command | What it does |
|---|---|
| `npm run dev` | Run on your laptop (http://localhost:3000) |
| `npm run build` | Check everything compiles before deploying |
| `npm run lint` | Check code quality |

## Where things are
```
supabase/setup.sql          Database: tables, security rules, admin functions (run once)
src/proxy.ts                Sends logged-out people to the login page
src/lib/auth.ts             "Who is logged in? Are they approved? Are they admin?"
src/lib/validate.ts         Checks every form (phone numbers, names, dates)
src/app/actions/            Code that runs when buttons are pressed (login, save, approve…)
src/app/(public)/           Welcome, Login, Register
src/app/pending/            "Waiting for approval" screen
src/app/home/               Resident screens (home, family, news, help, family ID, account)
src/app/admin/              Admin screens (dashboard, requests, houses, people, community, settings, activity, Excel)
src/app/admin/community/    Announcements, events, emergency numbers, complaints, blood & volunteers, reports
src/lib/push.ts             Sends app notifications (free web push)
public/sw.js                Shows notifications on the phone
src/components/             Reusable pieces (forms, buttons, navigation)
```

## App notifications (one time)
1. In the VS Code terminal: `npx web-push generate-vapid-keys`
2. Put the two keys in `.env.local` (and later in Vercel > Settings > Environment Variables):
   `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT=mailto:admin@pazhanchanacare.in`
3. Restart `npm run dev`. Make the keys ONCE — new keys mean everyone must turn notifications on again.
Phones need the real https site (after Vercel). iPhone: add to Home Screen first, then turn on.

## Ideas for later
Malayalam language · Fingerprint / passkey login · Play Store app
