# Progress log

Every change or update to this repo gets a dated entry here (newest first).
Times are Thailand time (UTC+7).

## 2026-12-04 00:00 – Project rules and this log
- Added `CLAUDE.md` (rules and order for working on this repo).
- Added `PROGRESS.md` (this file).

## 2026-12-03 23:57 – App is online
- Repo made public, default branch set to `main` (done by ARM.KM).
- GitHub Pages turned on: `main` branch, `/ (root)`.
- Pages build succeeded. App link: https://armkritsadama-spec.github.io/Learn_english_arm/app/
- Next: test on iPhone (add one English word and one Thai word).

## 2026-12-03 23:50 – Thai input
- Add word now accepts Thai. The app suggests English words (MyMemory API, free, no key, about 5,000 characters a day) and a Google Translate check link.
- Thai is saved with the word but never shown during practice.

## 2026-12-03 23:47 – Ideas from the video
- Source: "Stop Translating! How to Think in English" (https://youtu.be/ZCJzzZH_e34).
- Added: chunks (whole phrases), memory/feeling note and own sentence per word, Cambridge and Oxford Learner's dictionary links, "Today's English habits" daily checklist, "Mind gone blank?" filler phrases.

## 2026-12-03 23:44 – First version of Word Pictures app (`app/`)
- Add word: free pictures (Openverse, Wikimedia Commons) + English-only definition (Free Dictionary API). Pick the best picture, or use own photo or image link.
- Practice: 10–20 words a day (setting). Picture first, say the word, then check and listen.
- Spaced repetition: 1, 2, 4, 7, 14, 30 days. "Again" brings the word back tomorrow.
- Data saved on the phone (localStorage), with backup and restore.
- Tested in an iPhone-sized browser (online APIs mocked, because the build machine cannot reach them).

## 2026-12-03 23:40 – Start
- Goal: learn to think in English without translating from Thai.
- Method from the video: link English words directly to pictures and feelings, not to Thai words.
