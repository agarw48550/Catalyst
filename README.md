<p align="center">
  <img src="docs/banner.svg" alt="Catalyst — resume, reach-out, and interview practice for India and Singapore" width="920" />
</p>

<h1 align="center">Catalyst</h1>

<p align="center"><strong>A free career workspace for India and Singapore: save a role, shape the resume, reach out when you are under 18, and rehearse the interview.</strong></p>

<p align="center">
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-16-111111?logo=nextdotjs&logoColor=white" />
  <img alt="Clerk" src="https://img.shields.io/badge/Clerk-auth-6C47FF?logo=clerk&logoColor=white" />
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-data-3FCF8E?logo=supabase&logoColor=white" />
  <img alt="Vercel" src="https://img.shields.io/badge/Vercel-deploy-000000?logo=vercel&logoColor=white" />
</p>

<p align="center">
  <img src="docs/screenshots/home.png" alt="Catalyst home page with a student resume sample and under-18 reach-out path" width="860" />
</p>

## Why Catalyst

Most career tools treat every applicant the same. Catalyst starts from the role you actually want, then keeps the resume, outreach draft, and interview practice attached to that application.

- Search jobs and internships with location, including villages that have no local listings.
- Keep senior and degree-gated roles out of under-18 results; early-career adults see junior roles first.
- Review a resume before any rewrite, and accept or reject each change.
- Practice a live or text interview and read a report afterward.
- Use the site in 11 languages.

This repository does not publish a license file.

## What you can do

| | |
| --- | --- |
| **Location-aware job search** | Search by keyword and place. If a village has no listings, Catalyst says so and shows the wider area, nearest roles first. Internship searches keep real internships and widen across the state when a city is thin. |
| **Reach-out mode under 18** | From age 12, students can look up companies that have hosted school interns and draft a cold email to send themselves. |
| **Resume builder, review, and tailor** | Build a resume in steps, upload a PDF or Word `.docx`, or paste text. Review comes first. Tailor suggests edits you can accept or reject. |
| **Cold-email studio** | Draft and check a short outreach email. Catalyst does not send it for you unless Gmail send is explicitly enabled. |
| **Application and outreach tracker** | One-tap status on saved jobs (Saved → Offer) and cold emails (Draft → No reply), 7-day follow-up reminders, and a mobile-first board on `/dashboard/tracker`. |
| **Goal-based onboarding** | Skippable three-step start after sign-in (age, goal, field/location), then first listings or companies to reach out to, with a cold-email starter. Redo from Settings. |
| **Interview practice** | Live voice or text practice for a saved role, with difficulty, progress, and a written report. |
| **11 languages** | English, Hindi, Marathi, Odia, Chinese, Tamil, Malay, Spanish, French, Arabic, and Swahili. |

### Signed-in product (demo account / fake data)

Illustrative UI from a demo path (`demo@catalyst.test`, fictional student resume). Not a live user account.

<p align="center">
  <img src="docs/screenshots/product-builder.svg" alt="Resume builder with a student demo profile" width="720" />
</p>

<p align="center">
  <img src="docs/screenshots/product-review.svg" alt="Resume review strengths and gaps" width="720" />
</p>

<p align="center">
  <img src="docs/screenshots/product-tailor.svg" alt="Tailor change list with accept and reject" width="720" />
</p>

<p align="center">
  <img src="docs/screenshots/product-interview.svg" alt="Text interview practice turn" width="720" />
</p>

<p align="center">
  <img src="docs/screenshots/product-cold-email.svg" alt="Under-18 cold email draft copy-only" width="720" />
</p>

### Marketing / public search

<p align="center">
  <img src="docs/screenshots/jobs-hosahalli.png" alt="Job search for Hosahalli showing the Karnataka widen note" width="860" />
</p>

<p align="center">
  <img src="docs/screenshots/jobs-hindi.png" alt="The same widen note translated into Hindi" width="860" />
</p>

<p align="center">
  <img src="docs/screenshots/jobs-pager.png" alt="Job results pager showing page 2 of 2" width="720" />
</p>

<p align="center">
  <img src="docs/screenshots/about.png" alt="About page listing what is live and what is still on the roadmap" width="860" />
</p>

Screenshots mix a local production build with SVG product mocks using fake demo data.

## Architecture

```mermaid
flowchart LR
  Browser["Browser"] --> Next["Next.js App Router"]
  Next --> Clerk["Clerk session"]
  Next --> API["Route handlers"]
  API --> Supabase["Supabase with Clerk JWT and RLS"]
  API --> Jobs["Public job sources"]
  API --> AI["Gemma text models, then OpenRouter"]
  API --> Live["Gemini Live for voice interview"]
  API --> Mail["Mailgun, then Resend"]
  Jobs --> Places["Geocode and widen by city, district, state"]
```

Signed-in pages use Clerk. Marketing pages load Clerk only when a session cookie or an auth button needs it. Protected API routes check the Clerk user id before reading Supabase.

## Stack

- Next.js App Router, React, TypeScript
- Clerk for sign-in
- Supabase for applications, resumes, and interview sessions
- Google Gemma for resume review and tailor, with a second Gemma model and OpenRouter if the first call fails
- Gemini Live for voice interviews
- Public job boards and optional Adzuna, Jooble, and Jobicy feeds
- Vercel for deploy, plus a daily inactivity cleanup cron

## Quick start

```bash
npm install
cp .env.local.example .env.local
npm run dev
```

Fill `.env.local` with values from your own Clerk, Supabase, and model accounts. Names only:

From [`.env.example`](.env.example):

- `ADZUNA_APP_ID`
- `ADZUNA_API_KEY`
- `ADZUNA_API_URL`
- `ADZUNA_COUNTRY`
- `JOBICY_API_URL`

From [`.env.local.example`](.env.local.example):

- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
- `CLERK_SECRET_KEY`
- `NEXT_PUBLIC_CLERK_SIGN_IN_URL`
- `NEXT_PUBLIC_CLERK_SIGN_UP_URL`
- `NEXT_PUBLIC_CLERK_SIGN_IN_FORCE_REDIRECT_URL`
- `NEXT_PUBLIC_CLERK_SIGN_UP_FORCE_REDIRECT_URL`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `GEMINI_API_KEY`
- `GEMINI_API_KEY_SECONDARY`
- `GEMINI_API_KEY_TERTIARY`
- `TAVILY_API_KEY`
- `MAILGUN_API_KEY`
- `MAILGUN_DOMAIN`
- `MAILGUN_FROM_EMAIL`
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL`
- `NCS_API_KEY`
- `NCS_API_URL`
- `JOOBLE_API_KEY`
- `JOOBLE_API_URL`
- `REED_API_KEY`
- `FINDWORK_API_KEY`
- `USAJOBS_API_KEY`
- `USAJOBS_USER_AGENT`
- `CAREERJET_API_KEY`
- `JOBS2CAREERS_ID`
- `JOBS2CAREERS_PASS`
- `OPENROUTER_API_KEY`
- `NEXT_PUBLIC_APP_URL`
- `CRON_SECRET`

Apply the SQL in `config/migrations/` to the Supabase project before signing in and saving applications.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Local Next.js dev server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm test` | Vitest unit tests |
| `npm run test:e2e` | Playwright end-to-end tests |
| `npm run test:release` | Tests, typecheck, lint, and build |

## Project structure

```
app/                 Pages and API routes
components/          UI, marketing chrome, resume and job panels
lib/ai/              Model calls and JSON extraction
lib/jobs/            Search, location widen, eligibility, cold email
lib/resume/          Builder, review, tailor, PDF and DOCX
lib/i18n/            English strings and 10 extra locale packs
config/migrations/   Supabase SQL
docs/                Banner and screenshots
proxy.ts             Clerk route protection
```

## Age and privacy

- Accounts accept ages 10 to 100. Job and internship search opens at 12.
- Age or date of birth only shapes eligibility and under-18 results. It is not shown to employers.
- Under 18, even an Experience = Any search drops senior roles. Reach-out mode lists companies to contact yourself.
- Resume tailor may rephrase or reorder the source resume. Treat invented skills, tools, numbers, or projects as bugs — reject those changes.
- AI rewrite runs only after you agree. You can accept or reject each change.
- After 23 days without activity, Catalyst sends a warning. After 30 days, stored app data is deleted. The Clerk sign-in account is kept.

## Roadmap

1. Reliable resume review and tailor
2. ~~Application and outreach tracker with follow-ups~~ — shipped (this PR; apply `config/migrations/008_tracker_and_onboarding.sql`)
3. ~~Goal-based onboarding with a cold-email starter~~ — shipped (this PR)
4. Gmail send (later: Google Docs / Canva import)

## Contributing

1. Branch from the current launch branch.
2. Keep copy aligned with what the app actually ships.
3. Run `npm run typecheck`, `npm run lint`, and `npm test` before opening a pull request.
4. Do not commit `.env.local` or other secret files.
