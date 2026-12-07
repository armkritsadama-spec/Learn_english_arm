// Word Pictures: link English words directly to pictures (no translation).
// Words (with a small copy of each picture) are stored on this device in IndexedDB.
// Small settings live in localStorage.

const SETTINGS_KEY = 'wp.settings.v1';
const HABITS_KEY = 'wp.habits.v1';
const OLD_WORDS_KEY = 'wp.words.v1'; // localStorage key used by the first version
const DAYS_KEY = 'wp.days.v1';      // days with a finished practice (for the streak)
// Days until the next review for each level (Leitner spaced repetition).
const INTERVALS = [1, 2, 4, 7, 14, 30];
const IMG_MAX = 480;       // longest side of stored pictures, in pixels
const NET_TIMEOUT = 10000; // ms before an online lookup gives up

const $ = (id) => document.getElementById(id);

// ---------- small storage (localStorage) ----------
function load(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
  catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { return false; }
}
let settings = Object.assign({ daily: 15 }, load(SETTINGS_KEY, {}));

// ---------- word storage (IndexedDB, falls back to localStorage) ----------
// IndexedDB holds far more than localStorage (about 5 MB on iPhone), so pictures can be kept offline.
const idb = (() => {
  let dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('no IndexedDB'));
      const req = indexedDB.open('word-pictures', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('kv');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbp;
  }
  async function run(mode, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('kv', mode);
      const req = fn(tx.objectStore('kv'));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error('storage error'));
    });
  }
  return {
    get: (k) => run('readonly', (s) => s.get(k)),
    set: (k, v) => run('readwrite', (s) => s.put(v, k)),
  };
})();

let words = [];
let useIdb = true;

async function loadWords() {
  try {
    const stored = await idb.get('words');
    if (Array.isArray(stored)) return stored;
    const old = load(OLD_WORDS_KEY, []); // move words from the first version
    if (old.length) { await idb.set('words', old); localStorage.removeItem(OLD_WORDS_KEY); }
    return old;
  } catch {
    useIdb = false;
    return load(OLD_WORDS_KEY, []);
  }
}
let saveChain = Promise.resolve();
function saveWords() {
  // Save in order, so a slow save can never overwrite a newer one.
  const snapshot = words.slice();
  saveChain = saveChain.then(async () => {
    try {
      if (useIdb) await idb.set('words', snapshot);
      else if (!save(OLD_WORDS_KEY, snapshot)) throw new Error('full');
      return true;
    } catch {
      alert('Could not save. Your phone storage may be full. Download a backup in Settings.');
      return false;
    }
  });
  return saveChain;
}

// ---------- helpers ----------
function dateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const today = () => dateStr(new Date());
function addDays(n) { const d = new Date(); d.setDate(d.getDate() + n); return dateStr(d); }
const norm = (s) => s.trim().replace(/\s+/g, ' ').toLowerCase();

async function fetchJSON(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), NET_TIMEOUT);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
  finally { clearTimeout(t); }
}

// Download a picture and keep a small JPEG copy, so it loads fast, works offline
// and does not break if the website removes it. Returns null if not possible.
async function storeImage(src) {
  if (!src || src.startsWith('data:')) return src;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), NET_TIMEOUT);
  try {
    const r = await fetch(src, { signal: ctrl.signal, mode: 'cors' });
    if (!r.ok) return null;
    return await shrink(await r.blob());
  } catch { return null; }
  finally { clearTimeout(t); }
}
function shrink(blob) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, IMG_MAX / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * scale));
        c.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); // transparent PNGs get a white background
        ctx.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.75));
      } catch { resolve(null); }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    img.src = url;
  });
}

// ---------- tabs ----------
document.querySelectorAll('nav button').forEach((btn) => {
  btn.addEventListener('click', () => showTab(btn.dataset.tab));
});
function showTab(name) {
  document.querySelectorAll('nav button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.tab').forEach((s) => s.classList.toggle('active', s.id === name));
  if (name === 'practice') renderPracticeStart();
  if (name === 'words') renderWords();
  if (name === 'settings') renderSettings();
  if (name === 'add') loadWordList();
  window.scrollTo(0, 0);
}

// ---------- practice ----------
let queue = [], current = null, stats = { good: 0, again: 0 }, retried = new Set(), total = 0, shown = 0;

function dueWords() {
  const t = today();
  return words.filter((w) => w.due <= t).sort((a, b) => a.due.localeCompare(b.due) || a.box - b.box);
}
function updateBadge() {
  const n = Math.min(dueWords().length, settings.daily);
  $('badge').hidden = !n;
  $('badge').textContent = n;
}
// ---------- greeting and streak ----------
function renderGreeting() {
  const h = new Date().getHours();
  $('greeting').textContent = h < 12 ? 'Good morning! ☀️' : h < 18 ? 'Good afternoon! 🌤️' : 'Good evening! 🌙';
  const n = streak();
  $('streak').hidden = !n;
  $('streak').textContent = `🔥 ${n}`;
  $('streak').setAttribute('aria-label', `${n} day${n > 1 ? 's' : ''} in a row`);
}
// Days in a row with a finished practice, counting back from today (or yesterday, if not done yet today).
function streak() {
  const days = new Set(load(DAYS_KEY, []));
  let n = 0, back = days.has(today()) ? 0 : -1;
  while (days.has(addDays(back))) { n++; back--; }
  return n;
}
function markPractised() {
  const days = load(DAYS_KEY, []).filter((d) => d >= addDays(-400)); // keep about one year
  if (!days.includes(today())) days.push(today());
  save(DAYS_KEY, days);
}

function renderPracticeStart() {
  updateBadge();
  renderGreeting();
  if (!$('card').hidden) return; // session in progress
  $('done').hidden = true;
  // First use: explain the 3 steps instead of an empty screen.
  $('welcome').hidden = words.length > 0;
  $('practice-start').hidden = words.length === 0;
  if (!words.length) return;
  renderHabits();
  const due = dueWords().length;
  const n = Math.min(due, settings.daily);
  $('due-number').textContent = n ? n : '✓';
  if (!n) {
    $('due-summary').textContent = 'All done for today! Add new words, or come back tomorrow.';
  } else {
    $('due-summary').textContent = `word${n > 1 ? 's' : ''} to practise today` +
      (due > n ? ` (${due - n} more wait for tomorrow)` : '');
  }
  $('start-btn').hidden = !n;
  $('start-add').hidden = !!n;
  $('practice-start').querySelector('.today').classList.toggle('all-done', !n);
}
function goAdd() {
  showTab('add');
  setTimeout(() => $('word-input').focus(), 50);
}
$('welcome-add').addEventListener('click', goAdd);
$('start-add').addEventListener('click', goAdd);
$('done-add').addEventListener('click', goAdd);
$('done-back').addEventListener('click', () => { $('done').hidden = true; renderPracticeStart(); });
$('start-btn').addEventListener('click', () => {
  queue = shuffle(dueWords().slice(0, settings.daily));
  if (!queue.length) return renderPracticeStart();
  stats = { good: 0, again: 0 }; retried = new Set(); total = queue.length; shown = 0;
  $('practice-start').hidden = true;
  $('card').hidden = false;
  nextCard();
});
function nextCard() {
  current = queue.shift();
  if (!current) return finish();
  shown++;
  $('progress').textContent = `${shown} / ${total}`;
  $('bar-fill').style.width = `${Math.round(((shown - 1) / total) * 100)}%`;
  $('card-img').hidden = false;
  $('card-img').src = current.img;
  $('card-hint').textContent = 'What is this in English? Say it out loud first.';
  $('answer').hidden = true;
  $('reveal-btn').hidden = false;
  $('card-hint').hidden = false;
  if (queue[0]) new Image().src = queue[0].img; // preload the next picture
}
$('card-img').addEventListener('error', () => {
  // Picture missing (e.g. offline): give an English clue instead.
  if (!current) return;
  $('card-img').hidden = true;
  $('card-hint').textContent = current.def
    ? `Picture not available. Clue: ${current.def}`
    : 'Picture not available. Try to remember the word, then check.';
});
$('card-img').addEventListener('click', () => { if (!$('reveal-btn').hidden) reveal(); });
$('reveal-btn').addEventListener('click', reveal);
function reveal() {
  if (!current) return;
  $('card-memory').textContent = [current.memory, current.sentence && `"${current.sentence}"`].filter(Boolean).join('  ');
  $('card-memory').hidden = !current.memory && !current.sentence;
  // Your turn: a small situation to say out loud (strategy: link the word to a real moment).
  const ideas = ideasFor(current.word, current.pos, current.examples || (current.example ? [current.example] : []));
  $('card-turn').textContent = '💭 Your turn: ' + ideas.situation;
  $('card-word').textContent = current.word;
  $('card-word').classList.toggle('long', current.word.length > 14);
  $('card-phon').textContent = current.phonetic || '';
  renderSenses($('card-def'), sensesOf(current));
  $('reveal-btn').hidden = true;
  $('card-hint').hidden = true;
  $('answer').hidden = false;
  speak(current.word);
}
$('speak-btn').addEventListener('click', () => current && speak(current.word));
$('good-btn').addEventListener('click', () => grade(true));
$('again-btn').addEventListener('click', () => grade(false));

function grade(ok) {
  if (!current) return;
  const first = !retried.has(current.id);
  const w = words.find((x) => x.id === current.id);
  if (w && first) {
    // Only the first answer of the day changes the schedule.
    if (ok) { w.box = Math.min(w.box + 1, INTERVALS.length - 1); w.due = addDays(INTERVALS[w.box]); }
    else { w.box = 0; w.due = addDays(1); }
    w.reviews = (w.reviews || 0) + 1;
    saveWords();
  }
  if (first) ok ? stats.good++ : stats.again++;
  if (!ok && first) { retried.add(current.id); queue.push(current); total++; } // see it once more today
  nextCard();
}
function finish() {
  current = null;
  $('card').hidden = true;
  $('done').hidden = false;
  markPractised();
  renderGreeting();
  $('done-summary').textContent = `You knew ${stats.good} of ${stats.good + stats.again} words. ` +
    (stats.again ? `${stats.again} will come back tomorrow.` : 'Great job!');
  updateBadge();
  window.scrollTo(0, 0);
}
let voice = null;
function pickVoice() {
  const vs = speechSynthesis.getVoices();
  voice = vs.find((v) => v.lang === 'en-US' && v.localService) || vs.find((v) => v.lang?.startsWith('en')) || null;
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
function speak(text) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US'; u.rate = 0.9;
  if (voice) u.voice = voice;
  speechSynthesis.speak(u);
}
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---------- add word ----------
let draft = null;      // { word, def, example, phonetic, img, credit, thai }
let searchId = 0;      // ignore results from older searches
const THAI = /[฀-๿]/;
let thaiSource = '';   // Thai text the current word came from (saved, never shown in practice)

$('search-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const typed = $('word-input').value.trim().replace(/\s+/g, ' ');
  if (!typed) return;
  $('word-input').blur(); // close the iPhone keyboard so results are visible
  if (THAI.test(typed)) return translateThai(typed);
  if (norm(typed) !== $('thai-box').dataset.en) { thaiSource = ''; $('thai-box').hidden = true; }
  searchWord(typed);
});

// ---------- memory ideas: simple sentences and situations ----------
// Real example sentences come from the dictionary. Starters and situations are simple patterns
// chosen by word type, so they stay correct English. The user is invited to make their own.
function ideasFor(word, pos, examples = []) {
  // Dictionary words are common words, so use lower case in sentences ("Rain" -> "rain").
  const w = pos ? word.trim().toLowerCase() : word.trim();
  const isPhrase = /\s/.test(w);
  let starters, situation;
  if (isSentence(w) && !pos) {
    starters = [];
    situation = `When would you say this? Picture the place and the people, then say it out loud 3 times.`;
  } else if (isPhrase && !pos) {
    starters = [`"${w}." That's what I say when …`];
    situation = `When would you say "${w}"? Think of a real moment, then say it out loud.`;
  } else if (pos === 'verb') {
    starters = [`I ${w} every day.`, `My friend likes to ${w}.`, `I don't ${w} at night.`];
    situation = `See yourself doing it: where are you, and who is with you? Say: "Now I ${w} …"`;
  } else if (pos === 'adjective') {
    starters = [`Today I feel ${w}.`, `This is very ${w}.`, `It was ${w} yesterday.`];
    situation = `Remember a time something was ${w}. What did you see, hear or feel? Say 2 short sentences.`;
  } else if (pos === 'adverb') {
    starters = [`I walk ${w}.`, `She speaks ${w}.`];
    situation = `Picture someone doing something ${w}. Say what they do.`;
  } else {
    starters = [`I can see the ${w}.`, `I like the ${w}.`, `Where is the ${w}?`];
    situation = `Picture the ${w} in your day: where is it, what colour or size, how does it feel? Say 2 short sentences.`;
  }
  return { examples: examples.slice(0, 3), starters, situation };
}
function renderIdeas(ideas) {
  const box = $('ideas');
  box.replaceChildren();
  const add = (text, label) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.textContent = text;
    b.title = label;
    b.addEventListener('click', () => { $('sentence-input').value = text; $('sentence-input').focus(); });
    box.appendChild(b);
  };
  ideas.examples.forEach((t) => add(t, 'Dictionary example'));
  ideas.starters.forEach((t) => add(t, 'Simple sentence'));
  $('situation').textContent = '💭 ' + ideas.situation;
  $('ideas-wrap').hidden = false;
}

function resetAddForm() {
  $('practise-now').hidden = true;
  $('ideas-wrap').hidden = true;
  $('results').innerHTML = '';
  ['save-row', 'def-box', 'pick-hint', 'own-image', 'dict-links', 'suggest'].forEach((id) => ($(id).hidden = true));
  $('own-image').open = false;
}

// Thai -> English, only to find the English word. MyMemory: free, no key (about 5,000 characters a day).
async function translateThai(thai) {
  const id = ++searchId;
  draft = null; thaiSource = thai;
  resetAddForm();
  $('thai-box').hidden = false;
  $('thai-box').dataset.en = '';
  $('thai-from').textContent = thai;
  $('thai-options').innerHTML = '';
  $('gt-link').href = 'https://translate.google.com/?sl=th&tl=en&text=' + encodeURIComponent(thai);
  $('search-status').textContent = 'Finding the English word…';
  const data = await fetchJSON('https://api.mymemory.translated.net/get?langpair=th|en&q=' + encodeURIComponent(thai));
  if (id !== searchId) return;
  const raw = data ? [data.responseData?.translatedText, ...(data.matches || []).map((m) => m.translation)] : [];
  const options = [...new Set(raw
    .filter((t) => typeof t === 'string' && t.trim() && !THAI.test(t) && !/MYMEMORY|QUERY LENGTH|INVALID/i.test(t))
    .map((t) => norm(t.replace(/[.。!]+$/, ''))))].slice(0, 4);
  if (!options.length) {
    $('search-status').textContent = 'Could not translate. Use Google Translate below, then type the English word.';
    return;
  }
  $('search-status').textContent = '';
  options.forEach((en) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ghost'; b.textContent = en;
    b.addEventListener('click', () => {
      $('word-input').value = en;
      $('thai-box').dataset.en = en;
      searchWord(en);
    });
    $('thai-options').appendChild(b);
  });
}

async function searchWord(word) {
  const key = norm(word);
  if (words.some((w) => norm(w.word) === key) && !confirm(`"${word}" is already in your list. Add it again?`)) return;
  const id = ++searchId;
  draft = { word, img: null, thai: thaiSource };
  resetAddForm();
  $('own-image').hidden = false;
  const lookup = key.replace(/[.!?]+$/, '');
  $('cam-link').href = 'https://dictionary.cambridge.org/dictionary/learner-english/' + encodeURIComponent(lookup.replace(/ /g, '-'));
  $('oxf-link').href = 'https://www.oxfordlearnersdictionaries.com/search/english/?q=' + encodeURIComponent(lookup);
  $('dict-links').hidden = false;
  $('google-link').href = 'https://www.google.com/search?tbm=isch&q=' + encodeURIComponent(lookup);
  $('search-status').textContent = 'Searching…';
  $('thai-options').innerHTML = '';

  // A sentence: find pictures with its main words. A word or phrase: search it as it is.
  const imageQuery = isSentence(key) ? keyWords(key) : lookup;
  const [def, imgs, sugg] = await Promise.all([fetchDefinition(lookup), fetchImages(imageQuery), spellingSuggestions(word)]);
  if (id !== searchId) return; // a newer search started
  if (def) {
    Object.assign(draft, def);
    $('def-word').textContent = word;
    $('def-phon').textContent = def.phonetic || '';
    renderSenses($('def-list'), def.senses);
    $('def-source').textContent = def.source ? 'From ' + def.source : '';
    $('def-box').hidden = !def.senses.length && !def.phonetic;
  }
  // "Did you mean…?" only when the dictionary does not know it, or a word in a phrase looks misspelled.
  if (sugg.length && (!def || /\s/.test(lookup))) showSuggestions(sugg);
  if (!imgs.length) {
    $('search-status').textContent = 'No pictures found. Use your own picture below.';
    $('own-image').open = true;
    return;
  }
  $('search-status').textContent = '';
  $('pick-hint').hidden = false;
  const frag = document.createDocumentFragment();
  imgs.forEach((group) => {
    const h = document.createElement('p'); h.className = 'group-title'; h.textContent = group.label;
    const grid = document.createElement('div'); grid.className = 'grid' + (group.icons ? ' icons' : '');
    group.items.forEach((im) => {
      const el = document.createElement('img');
      el.src = im.thumb; el.alt = word; el.loading = 'lazy'; el.decoding = 'async';
      el.onerror = () => { el.remove(); if (!grid.children.length) { h.remove(); grid.remove(); } };
      el.addEventListener('click', () => {
        document.querySelectorAll('#results img').forEach((x) => x.classList.remove('selected'));
        el.classList.add('selected');
        choose(im.full || im.thumb, im.credit);
      });
      grid.appendChild(el);
    });
    frag.append(h, grid);
  });
  $('results').replaceChildren(frag);
}

function showSuggestions(list) {
  const box = $('suggest-options');
  box.replaceChildren();
  list.forEach((text) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip big-chip'; b.textContent = text;
    b.addEventListener('click', () => {
      $('word-input').value = text;
      searchWord(text);
      window.scrollTo(0, 0);
    });
    box.appendChild(b);
  });
  $('suggest').hidden = false;
}

// Meanings: a list of { pos, def, ex }. Old words saved only "def" and "example".
function sensesOf(w) {
  if (Array.isArray(w.senses) && w.senses.length) return w.senses;
  return w.def ? [{ pos: '', def: w.def, ex: w.example || '' }] : [];
}
function renderSenses(list, senses) {
  const frag = document.createDocumentFragment();
  senses.forEach((s) => {
    const li = document.createElement('li');
    if (s.pos) { const pos = document.createElement('span'); pos.className = 'pos'; pos.textContent = s.pos; li.append(pos, ' '); }
    li.append(s.def);
    if (s.ex) { const ex = document.createElement('div'); ex.className = 'example'; ex.textContent = `"${s.ex}"`; li.appendChild(ex); }
    frag.appendChild(li);
  });
  list.replaceChildren(frag);
}

const MAX_SENSES = 3;
// English-English meanings, up to 3, each with an example when there is one.
// 1) Free Dictionary API (single words). 2) Wiktionary (also phrases and idioms, e.g. "break the ice").
// Oxford cannot be used here: its API is paid, its rules forbid saving the meanings and need a secret key.
async function fetchDefinition(word) {
  const single = !/\s/.test(word);
  return (single && await freeDictionary(word)) || await wiktionary(word);
}
function packSenses(phonetic, senses, source) {
  // One meaning per word type first (noun, verb…), then more of the same type.
  const picked = [], types = new Set();
  senses.forEach((x) => { if (!types.has(x.pos) && picked.length < MAX_SENSES) { types.add(x.pos); picked.push(x); } });
  senses.forEach((x) => { if (!picked.includes(x) && picked.length < MAX_SENSES) picked.push(x); });
  if (!picked.length) return null;
  const examples = [...new Set(senses.map((x) => x.ex).filter(Boolean))].slice(0, 3);
  const first = picked[0];
  return {
    phonetic, senses: picked, source,
    def: `(${first.pos}) ${first.def}`, pos: first.pos,
    example: picked.map((x) => x.ex).find(Boolean) || examples[0] || '', examples,
  };
}
async function freeDictionary(word) {
  const data = await fetchJSON('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(word));
  if (!Array.isArray(data) || !data.length) return null;
  const phonetic = data.map((e) => e.phonetic || (e.phonetics || []).map((p) => p.text).find(Boolean)).find(Boolean) || '';
  const senses = [];
  for (const e of data) for (const m of e.meanings || []) for (const d of m.definitions || []) {
    if (d.definition) senses.push({ pos: m.partOfSpeech || '', def: d.definition, ex: d.example || '' });
  }
  return packSenses(phonetic, senses, 'Free Dictionary');
}
const textOf = (html) => new DOMParser().parseFromString(String(html || ''), 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
async function wiktionary(word) {
  const title = word.trim().replace(/ /g, '_');
  const data = await fetchJSON('https://en.wiktionary.org/api/rest_v1/page/definition/' + encodeURIComponent(title));
  const senses = [];
  for (const entry of data?.en || []) for (const d of entry.definitions || []) {
    const def = textOf(d.definition);
    if (!def) continue;
    const ex = textOf((d.parsedExamples || [])[0]?.example || (d.examples || [])[0] || '');
    senses.push({ pos: (entry.partOfSpeech || '').toLowerCase(), def, ex: ex.length < 160 ? ex : '' });
  }
  return packSenses('', senses, 'Wiktionary');
}

// ---------- spelling help: "Did you mean…?" ----------
// About 63,000 common English words (SCOWL list, see words.txt) are kept in the app, so this works offline.
// Datamuse (free, no key until Feb 2027) adds ideas when online.
const CONTRACTIONS = ("i'm i've i'd i'll you're you've you'd you'll he's he'd he'll she's she'd she'll it's it'll " +
  "we're we've we'd we'll they're they've they'd they'll that's there's here's what's who's where's how's let's " +
  "don't doesn't didn't can't couldn't won't wouldn't shouldn't isn't aren't wasn't weren't haven't hasn't hadn't mustn't needn't ain't y'all o'clock").split(' ');
let dictWords = null;
function loadWordList() {
  if (!dictWords) {
    dictWords = fetch('words.txt').then((r) => (r.ok ? r.text() : '')).then((txt) => {
      const map = new Map();
      let level = 0;
      for (const line of txt.split('\n')) {
        if (line.startsWith('#L')) level++;
        else if (line && line[0] !== '#') map.set(line, level);
      }
      CONTRACTIONS.forEach((c) => map.set(c, 1));
      return map;
    }).catch(() => new Map());
  }
  return dictWords;
}
const cleanWord = (w) => w.toLowerCase().replace(/[’‘]/g, "'").replace(/^[^a-z']+|[^a-z']+$/g, '');
function known(map, w) {
  return map.has(w) || (w.endsWith("'s") && map.has(w.slice(0, -2))) || (w.endsWith("s'") && map.has(w.slice(0, -1)));
}
// Edit distance where sound-alike changes cost less: k/c, s/z, i/y, f/v, a missing "h" (karisma → charisma).
const SOUND = ['ck', 'cs', 'sz', 'iy', 'ie', 'ea', 'ou', 'uo', 'fv', 'gj', 'dt', 'bp', 'mn'];
const SIMILAR = new Set(SOUND.flatMap((p) => [p, p[1] + p[0]]));
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = null, prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const ca = a[i - 1], cb = b[j - 1];
      const sub = ca === cb ? 0 : SIMILAR.has(ca + cb) ? 0.5 : 1;
      const ins = cb === 'h' || cb === ca || cb === b[j - 2] ? 0.5 : 1; // missing h or a double letter
      const del = ca === 'h' || ca === a[i - 2] ? 0.5 : 1;
      let v = Math.min(prev[j - 1] + sub, cur[j - 1] + ins, prev[j] + del);
      if (prev2 && i > 1 && j > 1 && ca === b[j - 2] && a[i - 2] === cb) v = Math.min(v, prev2[j - 2] + 1); // swapped letters
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev2 = prev; prev = cur;
  }
  return prev[b.length];
}
const NO_APOSTROPHE = new Map(CONTRACTIONS.map((c) => [c.replace("'", ''), c])); // "dont" -> "don't"
function closeWords(map, w, n = 4) {
  if (NO_APOSTROPHE.has(w)) return [NO_APOSTROPHE.get(w)];
  const max = w.length <= 4 ? 1 : 2;
  const found = [];
  for (const [cand, level] of map) {
    if (Math.abs(cand.length - w.length) > max || cand.includes("'") !== w.includes("'")) continue;
    const d = distance(w, cand, max);
    if (d <= max) found.push([cand, d + level * 0.15]); // closer first, then more common words
  }
  return found.sort((x, y) => x[1] - y[1]).slice(0, n).map((x) => x[0]);
}
async function datamuse(w) {
  const data = await fetchJSON('https://api.datamuse.com/words?max=5&sp=' + encodeURIComponent(w));
  return Array.isArray(data) ? data.map((x) => String(x.word || '')).filter((x) => /^[a-z' -]+$/.test(x)) : [];
}
// Returns suggestions to show, or [] if every word looks right.
async function spellingSuggestions(text) {
  if (THAI.test(text)) return [];
  const map = await loadWordList();
  if (!map.size) return [];
  const tokens = text.trim().split(/\s+/);
  if (tokens.length === 1) {
    const w = cleanWord(tokens[0]);
    if (!w || known(map, w) || /\d/.test(tokens[0])) return [];
    const local = closeWords(map, w);
    const online = (await datamuse(w)).filter((x) => x !== w && distance(w, x, 3) <= 3);
    return [...new Set([...local.slice(0, 2), ...online, ...local])].slice(0, 4);
  }
  // Phrase or sentence: fix each unknown word with its best guess, and offer the fixed text.
  let changed = false;
  const fixed = tokens.map((t, i) => {
    const w = cleanWord(t);
    if (!w || known(map, w) || /\d/.test(t)) return t;
    if (i > 0 && /^[A-Z]/.test(t)) return t; // probably a name
    const best = closeWords(map, w, 1)[0];
    if (!best) return t;
    changed = true;
    return t.replace(/[A-Za-z'’]+/, /^[A-Z]/.test(t) ? best[0].toUpperCase() + best.slice(1) : best);
  }).join(' ');
  return changed ? [fixed] : [];
}

// ---------- phrases and sentences ----------
// A sentence = 4 or more words, or ends with . ! ? It is saved as a whole "chunk".
const isSentence = (t) => /[.!?]$/.test(t.trim()) || t.trim().split(/\s+/).length >= 4;
const STOP = new Set(("a an the i me my you your he him his she her it its we us our they them their this that these those " +
  "is am are was were be been being do does did have has had will would can could should shall may might must " +
  "to of in on at by for with from up down out over about into than then so and or but not no if as just very " +
  "what when where who why how there here let's i'm it's don't can't won't").split(' '));
function keyWords(text) {
  const ws = text.toLowerCase().replace(/[’‘]/g, "'").split(/[^a-z']+/).filter((w) => w && !STOP.has(w));
  return (ws.length ? ws : text.split(/\s+/)).slice(0, 3).join(' ');
}

// Pictures come in groups, best match first. Each source fails quietly on its own.
async function fetchImages(word) {
  const [px, wp, ic, ov, wm] = await Promise.all([pixabay(word), wikipedia(word), icons(word), openverse(word), wikimedia(word)]);
  const seen = new Set();
  const uniq = (list, max) => list.filter((i) => i.thumb && !seen.has(i.thumb) && seen.add(i.thumb)).slice(0, max);
  return [
    { label: 'Pixabay photos and drawings', items: uniq(px, 9) },
    { label: 'Wikipedia (the real thing)', items: uniq(wp, 3) },
    { label: 'Icons (good for feelings and actions)', items: uniq(ic, 6), icons: true },
    { label: 'More photos', items: uniq([...ov, ...wm], 9) },
  ].filter((g) => g.items.length);
}

// Pixabay: clean photos, illustrations and vectors. Needs the user's own free key (saved on this phone only).
async function pixabay(word) {
  const key = (settings.pixabayKey || '').trim();
  if (!key) return [];
  const url = `https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(word.slice(0, 100))}` +
    '&image_type=all&safesearch=true&per_page=12&lang=en';
  const data = (await fetchJSON(url)) || (await jsonp(url));
  return (data?.hits || []).map((h) => ({
    thumb: (h.webformatURL || '').replace('_640', '_340'),
    full: h.webformatURL,
    credit: `Pixabay · ${h.user || ''}`,
  }));
}
// Fallback if the browser blocks a normal request: JSONP (Pixabay supports a "callback" parameter).
function jsonp(url) {
  return new Promise((resolve) => {
    const cb = 'pxcb' + Date.now() + Math.floor(Math.random() * 1000);
    const sc = document.createElement('script');
    const done = (v) => { delete window[cb]; sc.remove(); clearTimeout(t); resolve(v); };
    const t = setTimeout(() => done(null), NET_TIMEOUT);
    window[cb] = (data) => done(data);
    sc.onerror = () => done(null);
    sc.src = url + '&callback=' + cb;
    document.head.appendChild(sc);
  });
}

// Wikipedia: the main picture of the article usually shows exactly the thing. No key.
async function wikipedia(word) {
  const data = await fetchJSON('https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*' +
    '&generator=search&gsrlimit=4&gsrsearch=' + encodeURIComponent(word) +
    '&prop=pageimages&piprop=thumbnail&pithumbsize=' + IMG_MAX);
  return Object.values(data?.query?.pages || {})
    .sort((a, b) => (a.index || 0) - (b.index || 0))
    .map((p) => ({ thumb: p.thumbnail?.source, credit: 'Wikipedia: ' + p.title }));
}

// Iconify: colourful emoji-style icons. Good for words without a clear photo (happy, tired, freedom). No key.
const ICON_SETS = 'fluent-emoji-flat,noto,twemoji,openmoji';
async function icons(word) {
  const data = await fetchJSON(`https://api.iconify.design/search?query=${encodeURIComponent(word)}&limit=32&prefixes=${ICON_SETS}`);
  return (data?.icons || []).slice(0, 6).map((name) => {
    const [prefix, icon] = name.split(':');
    return { thumb: `https://api.iconify.design/${prefix}/${icon}.svg?height=256`, credit: 'Icon: ' + name };
  });
}
async function openverse(word) {
  // Openverse: openly licensed images, no API key needed.
  const data = await fetchJSON(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(word)}&page_size=12&mature=false`);
  return (data?.results || []).map((x) => ({
    thumb: x.thumbnail || x.url,
    credit: [x.title, x.creator, x.license && 'CC ' + String(x.license).toUpperCase()].filter(Boolean).join(' · '),
  }));
}
async function wikimedia(word) {
  // Wikimedia Commons file search, no API key needed.
  const data = await fetchJSON('https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*' +
    '&generator=search&gsrnamespace=6&gsrlimit=9&gsrsearch=' + encodeURIComponent(word + ' filetype:bitmap') +
    '&prop=imageinfo&iiprop=url&iiurlwidth=' + IMG_MAX);
  return Object.values(data?.query?.pages || {})
    .sort((a, b) => (a.index || 0) - (b.index || 0))
    .map((p) => ({ thumb: p.imageinfo?.[0]?.thumburl, credit: 'Wikimedia Commons: ' + p.title }));
}

function choose(src, credit) {
  if (!draft) return;
  if ($('ideas-wrap').hidden) renderIdeas(ideasFor(draft.word, draft.pos, draft.examples));
  draft.img = src; draft.credit = credit || '';
  $('chosen-img').src = src;
  $('save-row').hidden = false;
  $('save-row').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

$('url-input').addEventListener('change', (e) => {
  const v = e.target.value.trim();
  if (/^https?:\/\//i.test(v)) choose(v, 'My link');
});
$('file-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file || !draft) return;
  // Shrink the photo so it is small and fast.
  const data = await shrink(file);
  if (data) choose(data, 'My photo');
  else $('search-status').textContent = 'Could not open this photo. Try another one.';
});

$('practise-now').addEventListener('click', () => showTab('practice'));
$('save-btn').addEventListener('click', async () => {
  if (!draft?.img) return;
  const btn = $('save-btn');
  btn.disabled = true; btn.textContent = 'Saving…';
  const d = draft;
  // Keep our own small copy of the picture. If the website blocks this, keep the link instead.
  const img = (await storeImage(d.img)) || d.img;
  const word = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    word: d.word, def: d.def || '', example: d.example || '', phonetic: d.phonetic || '',
    img, credit: d.credit || '',
    pos: d.pos || '', examples: d.examples || [], senses: d.senses || [],
    thai: d.thai || '', memory: $('memory-input').value.trim(), sentence: $('sentence-input').value.trim(),
    box: 0, due: today(), added: today(), reviews: 0,
  };
  words.push(word);
  const ok = await saveWords();
  btn.disabled = false; btn.textContent = 'Save word';
  if (!ok) { words = words.filter((w) => w !== word); return; }
  draft = null; thaiSource = ''; $('thai-box').hidden = true; $('thai-box').dataset.en = '';
  ['word-input', 'url-input', 'memory-input', 'sentence-input', 'file-input'].forEach((id) => ($(id).value = ''));
  resetAddForm();
  $('search-status').textContent = `✓ Saved "${word.word}". Add another word, or practise now.`;
  $('practise-now').hidden = false;
  updateBadge();
  window.scrollTo(0, 0);
});

// Clear button in the word box: empty it and open the keyboard for a new word.
// (It is shown only when the box has text, by CSS :placeholder-shown.)
$('word-clear').addEventListener('click', () => {
  $('word-input').value = '';
  $('word-input').focus();
});

// ---------- word list ----------
$('filter-input').addEventListener('input', () => renderWords());
function renderWords() {
  const q = norm($('filter-input').value);
  const shownWords = [...words]
    .filter((w) => !q || norm(w.word).includes(q) || norm(w.def || '').includes(q))
    .sort((a, b) => a.word.localeCompare(b.word));
  $('words-count').textContent = words.length
    ? (q ? `${shownWords.length} of ${words.length} words` : `${words.length} word${words.length === 1 ? '' : 's'} · tap a word to hear it`)
    : 'No words yet. Add your first word in "Add word".';
  $('filter-input').hidden = words.length < 8; // only useful with a longer list
  const list = $('word-list');
  const frag = document.createDocumentFragment();
  shownWords.forEach((w) => {
    const li = document.createElement('li');
    const img = document.createElement('img');
    img.src = w.img; img.alt = w.word; img.loading = 'lazy'; img.decoding = 'async';
    img.onerror = () => { const ph = document.createElement('div'); ph.className = 'noimg'; img.replaceWith(ph); };
    const info = document.createElement('div'); info.className = 'info';
    const strong = document.createElement('strong'); strong.textContent = w.word;
    const dots = document.createElement('span'); dots.className = 'dots';
    dots.textContent = '●'.repeat(w.box + 1) + '○'.repeat(INTERVALS.length - w.box - 1);
    dots.title = `Level ${w.box + 1} of ${INTERVALS.length}`;
    const def = document.createElement('div'); def.textContent = w.def || ''; def.className = 'muted';
    info.append(strong, dots, def);
    info.addEventListener('click', () => speak(w.word));
    img.addEventListener('click', () => speak(w.word));
    const del = document.createElement('button'); del.textContent = '✕'; del.setAttribute('aria-label', 'Delete ' + w.word);
    del.addEventListener('click', () => {
      if (!confirm(`Delete "${w.word}"?`)) return;
      words = words.filter((x) => x.id !== w.id); saveWords(); renderWords(); updateBadge();
    });
    li.append(img, info, del);
    frag.appendChild(li);
  });
  list.replaceChildren(frag);
}

// ---------- settings ----------
async function renderSettings() {
  $('daily-range').value = settings.daily;
  $('daily-val').textContent = settings.daily;
  $('pixabay-key').value = settings.pixabayKey || '';
  if (navigator.storage?.estimate) {
    try {
      const { usage } = await navigator.storage.estimate();
      $('storage-info').textContent = `Storage used: ${(usage / 1048576).toFixed(1)} MB.`;
    } catch { /* not important */ }
  }
}
$('pixabay-key').addEventListener('change', (e) => {
  settings.pixabayKey = e.target.value.trim();
  save(SETTINGS_KEY, settings);
  $('pixabay-status').textContent = settings.pixabayKey ? '✓ Key saved on this phone.' : 'Key removed.';
});
$('daily-range').addEventListener('input', (e) => {
  settings.daily = Number(e.target.value);
  $('daily-val').textContent = settings.daily;
  save(SETTINGS_KEY, settings);
  updateBadge();
});
$('export-btn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ app: 'word-pictures', version: 2, words, settings })], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `word-pictures-backup-${today()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
});
$('import-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const list = Array.isArray(data.words) ? data.words.filter((w) => w && typeof w.word === 'string' && w.img) : null;
    if (!list) throw new Error('No word list in this file');
    if (!confirm(`Replace your ${words.length} words with ${list.length} words from the backup?`)) return;
    words = list.map((w) => ({ box: 0, due: today(), reviews: 0, ...w, id: w.id || Math.random().toString(36).slice(2) }));
    if (!(await saveWords())) return;
    if (data.settings) { settings = Object.assign(settings, data.settings); save(SETTINGS_KEY, settings); }
    $('settings-status').textContent = `✓ Backup restored: ${words.length} words.`;
    updateBadge();
    renderSettings();
  } catch (err) { $('settings-status').textContent = 'Could not read backup: ' + err.message; }
});

// ---------- daily habits (the video's strategies) ----------
const HABITS = [
  ['Talk out loud for 2–3 minutes', 'Say your plans for today: "Today I will…"'],
  ['Narrate your day in your head', 'Short and simple: "I am walking to the kitchen."'],
  ['Label or say 5 things around you', 'Chair, cup, mirror… link the word to the thing.'],
  ['Look words up in English only', "Cambridge or Oxford Learner's. Guess from context first."],
  ['Listen without pausing', 'A podcast or video. Understanding 60% is fine.'],
  ['15 minutes of English before sleep', 'Then review your day in English as you fall asleep.'],
];
function renderHabits() {
  const done = load(HABITS_KEY, {})[today()] || [];
  const frag = document.createDocumentFragment();
  const count = () => { $('habit-count').textContent = `${(load(HABITS_KEY, {})[today()] || []).length}/${HABITS.length}`; };
  HABITS.forEach(([title, tip], i) => {
    const li = document.createElement('li');
    li.classList.toggle('checked', done.includes(i));
    const label = document.createElement('label');
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = done.includes(i);
    cb.addEventListener('change', () => {
      const set = new Set(load(HABITS_KEY, {})[today()] || []);
      cb.checked ? set.add(i) : set.delete(i);
      save(HABITS_KEY, { [today()]: [...set] }); // keep only today
      li.classList.toggle('checked', cb.checked);
      count();
    });
    const txt = document.createElement('span');
    txt.textContent = title;
    const small = document.createElement('small'); small.textContent = tip;
    txt.appendChild(small);
    label.append(cb, txt); li.appendChild(label); frag.appendChild(li);
  });
  $('habits').replaceChildren(frag);
  count();
}

// Words saved by the first version kept only a link to the picture. Make a local copy when possible.
async function upgradeOldPictures() {
  let changed = false;
  for (const w of words.filter((x) => /^https?:/i.test(x.img))) {
    const copy = await storeImage(w.img);
    if (copy) { w.img = copy; changed = true; }
  }
  if (changed) saveWords();
}

// ---------- start ----------
(async () => {
  words = await loadWords();
  renderPracticeStart();
  // Ask the browser not to clear our data when the phone is low on space.
  navigator.storage?.persist?.().catch(() => {});
  if (navigator.onLine) upgradeOldPictures();
})();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
// When the app comes back after the night, refresh "today".
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && $('practice').classList.contains('active')) renderPracticeStart();
});
