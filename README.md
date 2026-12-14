# Pazhanchana Care (PJ Care)

**A private resident management platform, built solo for a 500-family community — replacing an outside vendor's quote.**

PJ Care lets families register their household online, and gives committee admins a single dashboard to verify, manage, and track everything — all from a secure, installable web app.

---

## What it does

| Who | Can do |
|---|---|
| **Anyone** | View the welcome page, register using an admin-issued access code, log in |
| **New resident (pending)** | Sees a simple "waiting for approval" screen until an admin verifies them |
| **Approved resident** | Manage their own household — add, edit or remove family members, update name/password |
| **Admin** | Review and approve registrations, search every record, manage accounts, reset passwords, export data, and track all activity |

---

## Meet Sahai — the built-in AI assistant

Sahai is PJ Care's own AI assistant, with its own mascot identity, designed to make the platform effortless to use:

- **Guides new residents through registration** — explains the access code, walks them through the sign-up form step by step, and answers questions so nobody gets stuck
- **Helps residents day-to-day** — quick answers on updating family details, checking status, and general app help
- **Speeds up admin work** — instant answers while reviewing requests
- Runs on fast, modern AI models, at zero added cost

---

## Built with privacy at the core

- **Gated access** — a private registration code, controlled by the community admin, keeps sign-ups limited to verified residents; nobody gets in without it
- **Strict data isolation** — residents can only ever see their own household, enforced at the database level (Row-Level Security), not just hidden in the interface
- **Full accountability** — every edit, every admin lookup, and every data export is logged
- **Session safety** — automatic logout after inactivity
- **No public footprint** — pages are excluded from search engines, with security headers enforced site-wide
- **Zero-knowledge passwords** — passwords are hashed; not even admins can ever see them
- **Minimal data collection** — residents verify with a selfie only; no ID documents are collected

---

## Tech stack

**Next.js 16** · **Supabase** (PostgreSQL, Auth, Row-Level Security) · **Vercel** · installable as a Progressive Web App on Android and iPhone

---

Designed and built end-to-end — frontend, backend, database and security architecture, and AI integration — as a single-developer project.
