# Progress log

Every change or update to this repo gets a dated entry here (newest first).
Times are Thailand time (UTC+7).

## 2026-12-07 22:30 – Clear button in the word box
Why: ARM.KM asked for a button to clear the word box (Add word).
- A round ✕ button inside the word box. Tap it: the box is empty and the keyboard opens for a new word.
- It shows only when the box has text (CSS `:placeholder-shown`, so it also works after the app fills the box itself).
- Cache `wp-v9` → `wp-v10`.
Tests: all pass (new: clear button hidden when empty, shown with text, empties the box and keeps focus). Test clicks on "Find pictures" now use `#search-form button.primary`, because the form has two buttons.
Not tested: the real iPhone.
Next: ARM.KM checks the ✕ button on iPhone.

## 2026-12-07 18:40 – New friendly, colourful design
Why: ARM.KM asked for a friendlier and more beautiful app.

Look:
- New colours: soft purple with warm orange. Round iPhone font (SF Pro Rounded). Soft cards with shadows. Dark mode looks good too.
- Header: app icon, a greeting ("Good morning! ☀️") and a 🔥 streak.
- Practice home: big purple card with today's number in a circle (turns green when all done). Habits have round tick boxes and turn green when done.
- Practice card: the picture sits in one big card; word in purple; "Your turn" in a warm box; gentle fade-in. "Not yet" is a soft red button, "I knew it" green.
- Add word: page title, numbered steps (1, 2, 3) in circles, search box in a card, picture grid with rounded corners; chosen picture is bigger with a purple ring. Word types (noun, verb) are small orange pills.
- My words and Settings: page titles, rounded cards, icons in Settings.
- Tab bar: clean line icons (instead of grey emoji), frosted glass, active tab has a purple pill.
- Buttons shrink a little when pressed (feels like a real app). Animations are turned off if the phone asks for less motion.

New:
- **Streak**: days in a row with a finished practice, saved on the phone (`wp.days.v1`, about one year kept).

No change to saved words or how they are stored. All ids kept, so all features work as before.
Cache `wp-v8` → `wp-v9`.
Tests: all pass (new: streak, greeting, all-done card). Tests now run with "reduce motion" for stable screenshots. Also checked dark mode screenshots.
Not tested: the real iPhone (build machine cannot reach github.io).
Next: ARM.KM opens the app on iPhone after merge and says what to change.

## 2026-12-07 16:00 – Spelling help, better meanings, phrases and sentences
Why: ARM.KM typed "karisma" and got pictures of an actress instead of "charisma". They also asked for meanings and examples from Oxford, and for short phrases and sentences.

1. **"Did you mean…?"**
- If the dictionary does not know a word, the app shows close words as buttons (karisma → charisma, karma). Tap one to search it.
- Uses a list of about 63,000 common English words inside the app (`app/words.txt`, from SCOWL, free licence, notice kept in the file). Works offline. Made by `tools/make-wordlist.js`.
- Sound-alike mistakes count less (k/c, s/z, missing "h", double letters), so the right word comes first. "dont" → "don't".
- Datamuse (free, no key) adds ideas when online. Note: Datamuse will need a free key from 1 Feb 2027; the word list inside the app still works without it.
- Phrases and sentences: each unknown word is fixed, and the whole fixed sentence is offered ("I am lerning…" → "I am learning…"). Words with a capital letter in the middle are treated as names.

2. **Meanings**
- Oxford: not possible. The Oxford API is paid (trial: 500 calls, letter A only), its rules forbid saving the meanings and require a secret key, and copying the Oxford website is not allowed. Instead there is a big **"Open in Oxford Learner's"** button.
- Up to 3 meanings (one per word type first: noun, verb…), each with its own example. Source shown under the meanings.
- Sources: Free Dictionary API (single words), then Wiktionary (also phrases and idioms like "break the ice").
- Practice shows the saved meanings as a list. Old words still show their one meaning.

3. **Phrases and short sentences**
- Phrases get meanings from Wiktionary.
- A sentence (4+ words, or ends with . ! ?) is saved as a whole chunk. Pictures are found with its main words (small words like "I", "am", "the" are skipped).
- Ideas for a sentence: a "When would you say this?" situation instead of word starters.

Other: cache `wp-v7` → `wp-v8`; `words.txt` is saved for offline use.
Tests: all pass (new: did-you-mean, offline spelling help without Datamuse, Wiktionary idiom, sentence fix and key-word pictures, meanings list in practice).
Not tested: real Datamuse, Wiktionary and Free Dictionary answers (build machine cannot reach them). Wiktionary's definition API is an older Wikimedia API; I could not confirm how long it will stay.
Next: ARM.KM tests on iPhone: "karisma", "break the ice", and a short sentence.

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
