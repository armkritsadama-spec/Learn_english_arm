# Progress log

Every change or update to this repo gets a dated entry here (newest first).
Times are Thailand time (UTC+7).

## 2026-12-04 00:20 – Better pictures and memory sentences
Why: ARM.KM said the suggested pictures often did not match the word, and asked for simple sentences or situations to help remember each word.

Pictures:
- Compared sources. Unsplash: no (key must stay secret, needs a server, and pictures must stay as Unsplash links, so no offline copy). Pexels: photos only. **Pixabay: chosen** (free key, 100 searches a minute, photos plus drawings and vectors, saving a copy is allowed). ARM.KM chose "Yes, I'll get a free Pixabay key".
- Pixabay key is typed in **Settings → Better pictures**. It is saved on the phone only, never in the repo. Without a key the app still works.
- New free sources with no key: **Wikipedia** (the main picture of the article, usually the real thing) and **Iconify emoji icons** (Fluent, Noto, Twemoji, OpenMoji – good for feelings and actions like "happy", "tired").
- Results are now grouped, best first: Pixabay → Wikipedia → Icons → More photos (Openverse, Wikimedia).

Memory sentences (video strategy 4):
- When you pick a picture, the app shows **ideas**: up to 3 real dictionary example sentences, plus simple starters for the word type (noun / verb / adjective / adverb / phrase). Tap one to put it in "My own sentence", then change it to your own life.
- A short **situation** prompt (e.g. "Picture the rain in your day: where is it…? Say 2 short sentences.").
- In practice, after "Show the word", a **"Your turn"** situation asks you to say your own sentence out loud.
- Checked Tatoeba (sentence database): its API v1 docs do not say the response format or browser (CORS) support, so it was not added.

Tests: 55 checks pass (new: picture groups, Pixabay with key, icon saved as picture copy, sentence ideas, situation in practice).
Not tested: real Pixabay, Wikipedia and Iconify responses (build machine cannot reach them).
Next: ARM.KM adds a Pixabay key and tests on iPhone.

## 2026-12-04 00:30 – Final review: bugs, speed, offline, and easier UI
Bugs fixed:
- Picture links could break later or not load offline → the app now saves its own small copy of each picture (about 12 KB) when you save a word. Old words are copied automatically.
- Storage was localStorage (about 5 MB, could fill up) → words now live in IndexedDB (much bigger). Old words move over automatically. The app also asks the phone to keep the data.
- Online lookups could hang forever → 10-second time limit.
- Two quick searches could mix results → only the newest search is shown.
- "Again" words: the score counted the second try → now only the first try counts.
- A missing picture in practice showed a broken image → now shows an English clue.
- Words were changed to lower case ("I don't know" → "i don't know") → original case kept; duplicate check ignores case.
- Dictionary only read the first meaning for an example → searches all meanings.
- Backup restore accepted broken files → now checks each word.
- "Today" did not change if the app stayed open overnight → refreshes when the app is opened again.
- Buttons with the `hidden` attribute could still show (CSS bug) → fixed.

Speed and offline:
- Service worker now shows the saved app at once and updates in the background (stale-while-revalidate); old caches are deleted.
- Next practice picture is preloaded; lists are built in one step.
- Root link (`/Learn_english_arm/`) now opens the app.

Easier to use (UX/UI):
- Bottom tab bar (easy for the thumb) with a red badge showing words due today.
- Welcome screen on first use with 3 simple steps and one button.
- Practice: big number of words for today, progress bar, tap the picture to show the word, buttons "✗ Not yet" / "✓ I knew it", clear summary at the end with "Add new words" and "Back".
- Add word: numbered steps (1. Type, 2. Choose, 3. Save), keyboard closes after search, "Practise now" button after saving.
- My words: tap a word to hear it, level shown as dots, search box when the list is long.
- Habits: shows how many are done today (e.g. 2/6).
- Settings: note that the iPhone Home Screen app and Safari keep separate word lists; storage used.

Tests: `tests/app.test.js` (Playwright, iPhone 13 size, online services mocked) – 39 checks, all pass.
Not tested: real Openverse, Wikimedia, dictionary and MyMemory responses, and a real iPhone (build machine cannot reach them).
- CLAUDE.md updated: storage is now IndexedDB; tests run with `node tests/app.test.js`.
Next: ARM.KM tests on iPhone.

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
