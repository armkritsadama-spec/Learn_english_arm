# Rules for working on this repo

## Goal
Help ARM.KM (Thai native speaker) learn to **think in English without translating from Thai**.
The method comes from the video "Stop Translating! How to Think in English" (https://youtu.be/ZCJzzZH_e34):
link English words directly to pictures, feelings and real moments.

## Order of work (every change)
1. Read `PROGRESS.md` to see what was done last.
2. Make the change.
3. Test it (see Testing below).
4. Add a dated entry at the top of `PROGRESS.md`: what changed, why, and what is next.
5. Commit the change and the `PROGRESS.md` entry together.

## Rules
- **Always update `PROGRESS.md`** on every change or update. No change without a log entry.
- **Replies to the user:** simple, short English, with Thai beside it in brackets. Example: "The app is online. (แอปออนไลน์แล้ว)"
- **No translation in practice:** Thai may be used only when adding a word (to find the English word). Never show Thai during practice.
- **Keep it simple:** plain HTML, CSS and JavaScript in `app/`. No build step, no paid services. No API keys in the repo. Exception approved by ARM.KM: the user's own free Pixabay key, typed in Settings and stored only on the phone.
- **User data stays on the phone** (IndexedDB for words and pictures, localStorage for small settings). Never put the user's word list in the repo.
- **Don't guess:** if something cannot be checked (for example a website the build machine cannot reach), say so.

## Testing
- Test every change on an iPhone-sized screen: run `node tests/app.test.js` (Playwright, "iPhone 13" device). Add checks for new features. It must end with "ALL PASSED". Screenshots go to `tests/screens/` (not committed).
- The build machine cannot reach the image, dictionary and translation APIs, or github.io. Mock them in tests and ask the user to check the real app on their iPhone.

## Hosting
- GitHub Pages from `main`, `/ (root)`.
- App link: https://armkritsadama-spec.github.io/Learn_english_arm/app/
- After changing app files, bump the cache name in `app/sw.js` (e.g. `wp-v3` → `wp-v4`) so phones get the update.
