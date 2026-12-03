# learn_english_arm

Tools for learning to **think in English without translating**.

## Word Pictures app (`app/`)

The method: connect each English word straight to a **picture**, not to a Thai word.

1. **Add word** – type a new English word or chunk. You can also type Thai: the app suggests the English word (MyMemory, free, no key), then continues in English. Thai is never shown during practice. The app shows free pictures (Pixabay with your own free key, Wikipedia, emoji icons, Openverse and Wikimedia Commons), simple sentence ideas, and an English-only definition (Free Dictionary API). Tap the picture that helps you remember it best. You can also use a photo from your phone or paste an image link.
2. **Practice** – every day the app picks 10–20 words (you choose the number in Settings). You see only the picture, say the word out loud, then tap **Show the word** to check and hear it.
3. **Spaced repetition** – "Got it" moves a word up a level, so it comes back after 1, 2, 4, 7, 14, then 30 days. "Again" resets it to tomorrow and shows it once more today.

Ideas from the video "Stop Translating! How to Think in English" that are built in:
- **Chunks**: add whole phrases like "I don't know", not just single words.
- **Memory or feeling note**: link a word to a real moment, sound or feeling (e.g. rain → drops on the window), plus your own sentence.
- **English-only dictionary links**: Cambridge and Oxford Learner's.
- **Today's English habits**: a daily checklist (talk out loud, narrate your day, label things, listen without pausing, English before sleep).
- **Mind gone blank?**: filler phrases to buy time in a conversation.

Your words are saved only in the browser on your device (localStorage). Use **Settings → Download backup** now and then.

### Use it on iPhone

Open the app's web address in **Safari**, tap **Share → Add to Home Screen**. It then opens like a normal app.

### Run it on a computer

It is plain HTML/JS with no build step. From the repo folder:

```sh
python3 -m http.server 8000 --directory app
```

Then open http://localhost:8000.
