# Progress

Checked on 15 December 2026 on Windows 11 with Edge.

## Phases

| Phase | What works | Main files |
| --- | --- | --- |
| 1. Foundation | Dummy Google sign-in, phone code with limits, 4-step onboarding, 11 stationery collections plus your own 8 colours, fonts, papers, borders, light and dark | `src/app`, `src/features/auth`, `src/lib/theme.ts` |
| 2. Home and Diary | A bookshelf of diaries with their own covers, a book that opens and turns its pages (drag a corner, swipe, keys or buttons), a ribbon, optional page sound, rich editor, autosave, recovery after a closed tab, stickers, photos, video, voice, music links, moods, tags, books, search, filters | `src/features/home`, `src/features/diary` |
| 3. Calendar | Month, week, day, list, repeats, editing one or all of a series, categories, stickers, pages linked to events | `src/features/calendar`, `src/lib/recurrence.ts` |
| 4. Plans | Tasks, routines, reminders, snooze, rule-based margin notes that only suggest | `src/features/plan`, `src/lib/assistant.ts` |
| 5. Create | Notebook, canvas, mind maps, moodboards, copying an idea to a page, event, task or reminder. No AI | `src/features/create` |
| 6. Stickers | 102 original painted stickers: 30 free, 12 free tapes, bows and labels, and 5 packs of 12 at ₹89. Studio with crop, hand cut-out, shapes, four edge styles, words, artwork, pen and eraser. Shop, restore, owner's studio | `src/features/stickers` |
| 7. Memories | Timeline, on this day, month and year summaries, photos, voice, moods, collections | `src/features/memories` |
| 8. Offline and backup | Opens and saves offline, sync queue, conflict choices, export, import, install | `src/db/sync.ts`, `src/features/space` |
| 9. Real services | Tables, access rules, private storage and payment functions written | `supabase`, `src/backend/supabase.ts` |

## Tests run

- Unit and database tests: 101 passed. The SQL ran in a real Postgres with stand-ins for Supabase's own parts.
- `npm run test:e2e`: 20 flows passed, including turning pages and 11 screens at phone size.
- `npm run test:offline`: 10 flows passed on the built app, including two devices editing one page.
- Every screen was looked at in Edge at phone, tablet and desktop size. Light and dark were both checked, but not every one of the 11 collections on every screen.

## Not tested

- Supabase, Google, SMS and Razorpay against live accounts. The payment functions have not been run.
- Safari, Firefox, and real phones. Phone size was checked in Edge.

## What remains

- **Reminders when the app is closed.** They show while DearDay is open. Alerts after closing need a push server that has not been built.
- **Premium art.** The five built-in packs ship inside the app, so a technical person could extract them without paying. Move them to private storage before selling.
- **Encryption.** Pages are not end-to-end encrypted, and the app says so.
- **Time zones.** Dates and times follow the device's time zone.
- **Build tool warnings.** `npm audit` lists 4 moderate issues in the tool that makes the offline copy. They affect building, not the running app. The offered fix downgrades that tool.

## Accounts needed to go live

Supabase project, Google OAuth client, SMS provider, Razorpay account, and hosting with HTTPS.

## The redesign (15 December 2026)

Each part of the app borrows from a physical thing: the frame is a cloth-bound book, the diary opens and turns its pages, Memories is an album, the shop hangs packets, and the studio is a cutting mat.

- `src/styles/app.css` colours, lettering, buttons and forms. `book.css` the diary and bookshelf. `rooms.css`, `studio.css` and `self.css` the other rooms.
- `src/features/diary/book` the book: `pages.tsx` lays entries out on pages, `turning.ts` bends the paper, `OpenBook.tsx` handles opening and turning.
- `src/assets/art` the painted artwork as WebP. `src/lib/artwork.ts` finds it by name.
- With reduced motion turned on in the system, pages change with a short fade.
- Page sound is off until someone turns it on, in the diary or under My Space, Appearance.
- `supabase/migrations/0002_bookshelf.sql` adds the cover, foil and ribbon of each diary. It has only run in the test database.
- `e2e/look.mjs` photographs any screen: `node e2e/look.mjs phone lavender-dark /diary`.

## The website demo

- `src/backend/device.ts` replaces the practice server. It is only used by `npm run build:pages`.
- 19 walkthroughs passed on it, served from a `/DearDay/` folder as GitHub does. `e2e/pages.mjs` also checks offline use, signing out and that another browser sees nothing.
- The sticker artwork, including the paid packs, can be copied from a public repository and from the website.
