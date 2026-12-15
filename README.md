# DearDay

*Your life, beautifully remembered.* A diary, calendar, idea space and memory book that works offline.

![DearDay on a computer](docs/desktop.png)

![DearDay on a phone](docs/phone.png)

## Run it

You need Node.js 22 or newer.

```powershell
npm install
npm run dev
```

Open http://localhost:5173. No keys or accounts are needed.

## What is practice and what is real

Without any keys, DearDay uses a small practice backend that runs inside `npm run dev` and only answers this computer.

| Part | In practice mode | To make it real |
| --- | --- | --- |
| Google sign-in | **Dummy.** Type any name and email. Nobody checks who you are | Supabase with the Google provider |
| Phone code | **Dummy.** No SMS is sent; the code is shown on screen | An SMS provider in Supabase |
| Buying stickers | **Dummy.** A stand-in window lets you approve or decline. No money moves | Razorpay keys |
| Backup | Saved to the `.dearday-dev` folder on this PC | Supabase |
| Everything else | Real: diary, photos, voice, calendar, boards, stickers, offline use | Nothing to do |

The practice sign-in has no password, so do not put it on the internet.

**Shop owner:** sign in with `owner@dearday.test` and open My Space, then Shop studio. Nobody else sees it. Change the address with the `DEARDAY_OWNER_EMAILS` environment variable.

## The website demo

https://warahgroup.github.io/DearDay/

GitHub Pages has no server, so `npm run build:pages` makes a version where everything stays in each visitor's own browser. Sign-in, phone codes and payments are stand-ins, and nothing is backed up. Clearing the browser erases that diary. To put a new version online, run `npm run publish:pages`. It needs `gh auth login` first.

## Checks

```powershell
npm test               # dates, reminders, sync, payments, themes, and the SQL in a real Postgres
npm run build          # type check and production build
npm run test:e2e       # drives the app in Edge; start `npm run dev` first
npm run test:offline   # offline, two devices, backup files; run `npm run build` and `npm run preview` first
```

The last two make test accounts in `.dearday-dev`. Screenshots go to `e2e/out`. To use Chrome, set `E2E_CHANNEL=chrome`.

Offline opening and installing need the built app (`npm run build`, `npm run preview`, then http://localhost:4173), because the offline copy is not made in development. Port 4173 and port 5173 keep separate diaries in the browser, joined by the backup when you sign in with the same email.

## Switch to the real services

These steps are written but have **not been run against a live project**, because that needs your accounts.

1. Create a Supabase project. Run `supabase link`, then `supabase db push`. This applies the files in `supabase/migrations`.
2. Copy `.env.example` to `.env.local` and fill in the project URL and the anon key. The app switches over by itself.
3. Google: make an OAuth client in Google Cloud and put its ID and secret in Supabase, under Authentication, Providers, Google. Add your site address to the redirect URLs.
4. SMS: turn on the Phone provider in Supabase with a provider such as Twilio.
5. Razorpay: set the secrets, then deploy the functions.
   ```powershell
   supabase secrets set RAZORPAY_KEY_ID=... RAZORPAY_KEY_SECRET=... RAZORPAY_WEBHOOK_SECRET=... SITE_URL=https://your-site
   supabase functions deploy
   ```
   In Razorpay, point a webhook for `payment.captured` at the `razorpay-webhook` function.
6. Make yourself the shop owner in the SQL editor: `insert into public.shop_owners values ('<your user id>');`

Never put the service role key, the Razorpay secret or SMS keys in a `VITE_` variable. Those are sent to every visitor.

## Where things are

- `src/db` the database on the device, and sync
- `src/backend` one interface with two versions: `practice.ts` and `supabase.ts`
- `src/features` one folder per section
- `src/assets/art` the original painted stickers, covers, flowers and papers; `src/features/stickers/art.json` lists the stickers
- `src/styles` the design system
- `server` the practice backend
- `supabase` tables, access rules and payment functions

See [docs/PROGRESS.md](docs/PROGRESS.md) for what is finished and what remains.
