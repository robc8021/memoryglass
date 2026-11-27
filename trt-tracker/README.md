# T-Log — TRT tracker

A private, offline-first phone app for tracking testosterone injections and how you feel day to day.
It is a Progressive Web App (PWA): you install it from the browser onto your Samsung home screen and
it runs full-screen like a native app — no Play Store needed. **All data stays on your phone.**

## Features

- **Injection log** — date/time, compound, dose (mg), concentration → auto-calculated draw volume
  (mL and U-100 syringe units), injection site, notes.
- **Schedule** — "next injection" countdown based on your interval, with overdue warning.
- **Site rotation** — suggests the least-recently-used site and shows when each site was last used.
- **Daily check-in** — weight plus 1–10 ratings for mood, energy, mental sharpness, libido and sleep,
  side-effect tags and free-text notes. Back-fill or edit any past day.
- **Trends** — charts for every metric (14d / 30d / 90d / 1y / all) with injection days marked and a
  7-day rolling average. Tap a chart to see exact values.
- **Injection-cycle analysis** — average ratings by days since your last injection, with plain-language
  notes like "Energy peaks around day 2 and dips around day 6".
- **Reminders** — one tap adds a repeating injection reminder or daily check-in reminder to Samsung
  Calendar / Google Calendar (.ics file).
- **Your data** — JSON backup/restore, CSV export for your doctor or a spreadsheet, light/dark theme,
  lb/kg.

## Install on your Samsung phone

The app needs to be served over HTTPS once so your phone can install it. The easiest free option is
GitHub Pages:

1. Merge this branch into `main` (or pick this branch in step 2).
2. On GitHub, open the repo → **Settings → Pages** → *Build and deployment* → Source: **Deploy from a
   branch**, Branch: `main`, folder `/ (root)` → **Save**.
3. After a minute, open `https://<your-github-username>.github.io/memoryglass/trt-tracker/` in
   **Chrome** or **Samsung Internet** on your phone.
4. Chrome: tap **⋮ → Add to Home screen → Install**.
   Samsung Internet: tap **☰ → Add page to → Home screen**.
5. Launch **T-Log** from your home screen. After the first load it works fully offline.

> Note: GitHub Pages on a free account requires the repo to be public. The app code is public, but your
> health data is **not** — it never leaves your phone.

## Backups

Your entries live in the browser storage of the installed app. Uninstalling the app or clearing
Chrome's site data deletes them, so use **Settings → Back up (JSON)** periodically and keep the file
somewhere safe (Google Drive, Samsung Cloud, email to yourself). **Restore from backup** loads it on a
new phone.

## Files

| File | Purpose |
|---|---|
| `index.html` | App layout |
| `styles.css` | Styling (light + dark) |
| `app.js` | All app logic, charts, storage |
| `sw.js` | Service worker for offline use |
| `manifest.webmanifest`, `icons/` | Home-screen install metadata and icons |

T-Log is a personal log, not medical advice.
