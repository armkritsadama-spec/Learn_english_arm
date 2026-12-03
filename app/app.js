// Word Pictures: link English words directly to pictures (no translation).
// All data is stored in this browser's localStorage.

const STORE_KEY = 'wp.words.v1';
const SETTINGS_KEY = 'wp.settings.v1';
// Days until the next review for each box (Leitner spaced repetition).
const INTERVALS = [1, 2, 4, 7, 14, 30];

const $ = (id) => document.getElementById(id);

// ---------- storage ----------
function load(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
  catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch (e) { alert('Could not save. Storage may be full: ' + e.message); return false; }
}
let words = load(STORE_KEY, []);
let settings = Object.assign({ daily: 15 }, load(SETTINGS_KEY, {}));
const saveWords = () => save(STORE_KEY, words);

// ---------- dates ----------
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function addDays(n) {
  const d = new Date(); d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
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
}

// ---------- practice ----------
let queue = [], current = null, stats = { good: 0, again: 0 }, retried = new Set();

function dueWords() {
  const t = today();
  return words.filter((w) => w.due <= t).sort((a, b) => a.due.localeCompare(b.due) || a.box - b.box);
}
function renderPracticeStart() {
  if (!$('card').hidden) return; // session in progress
  renderHabits();
  $('done').hidden = true;
  $('practice-start').hidden = false;
  const due = dueWords().length;
  if (!words.length) {
    $('due-summary').textContent = 'No words yet. Go to "Add word" to add your first one.';
    $('start-btn').hidden = true;
  } else if (!due) {
    $('due-summary').textContent = 'Nothing to review today. Add new words, or come back tomorrow.';
    $('start-btn').hidden = true;
  } else {
    const n = Math.min(due, settings.daily);
    $('due-summary').textContent = `${n} word${n > 1 ? 's' : ''} to practise today (${due} due, limit ${settings.daily}).`;
    $('start-btn').hidden = false;
  }
}
$('start-btn').addEventListener('click', () => {
  queue = shuffle(dueWords().slice(0, settings.daily));
  stats = { good: 0, again: 0 }; retried = new Set();
  $('practice-start').hidden = true;
  $('card').hidden = false;
  nextCard();
});
function nextCard() {
  current = queue.shift();
  if (!current) return finish();
  $('progress').textContent = `${queue.length + 1} left`;
  $('card-img').src = current.img;
  $('answer').hidden = true;
  $('reveal-btn').hidden = false;
  $('card-hint').hidden = false;
}
$('reveal-btn').addEventListener('click', () => {
  $('card-memory').textContent = [current.memory, current.sentence && `"${current.sentence}"`].filter(Boolean).join('  ');
  $('card-memory').hidden = !current.memory && !current.sentence;
  $('card-word').textContent = current.word;
  $('card-phon').textContent = current.phonetic || '';
  $('card-def').textContent = current.def || '';
  $('card-ex').textContent = current.example ? `"${current.example}"` : '';
  $('reveal-btn').hidden = true;
  $('card-hint').hidden = true;
  $('answer').hidden = false;
  speak(current.word);
});
$('speak-btn').addEventListener('click', () => speak(current.word));
$('good-btn').addEventListener('click', () => grade(true));
$('again-btn').addEventListener('click', () => grade(false));

function grade(ok) {
  const w = words.find((x) => x.id === current.id);
  if (w && !retried.has(w.id)) {
    // Only the first answer of the day changes the schedule.
    if (ok) { w.box = Math.min(w.box + 1, INTERVALS.length - 1); w.due = addDays(INTERVALS[w.box]); stats.good++; }
    else { w.box = 0; w.due = addDays(1); stats.again++; }
    w.reviews = (w.reviews || 0) + 1;
    saveWords();
  }
  if (!ok && !retried.has(current.id)) { retried.add(current.id); queue.push(current); } // see it once more today
  nextCard();
}
function finish() {
  $('card').hidden = true;
  $('done').hidden = false;
  $('done-summary').textContent = `First try: ${stats.good} got it, ${stats.again} to review again tomorrow.`;
}
function speak(text) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US'; u.rate = 0.9;
  speechSynthesis.speak(u);
}
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---------- add word ----------
let draft = null; // { word, def, example, phonetic, img, credit }

const THAI = /[\u0E00-\u0E7F]/;
let thaiSource = ''; // Thai text the current word came from (never shown in practice)

$('search-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const typed = $('word-input').value.trim();
  if (!typed) return;
  if (THAI.test(typed)) return translateThai(typed);
  if (!$('thai-box').hidden && $('thai-box').dataset.en !== typed.toLowerCase()) { thaiSource = ''; $('thai-box').hidden = true; }
  searchWord(typed.toLowerCase());
});

// Thai -> English, only to find the English word. MyMemory: free, no key (about 5,000 characters a day).
async function translateThai(thai) {
  thaiSource = thai;
  $('results').innerHTML = '';
  ['save-row', 'def-box', 'pick-hint', 'own-image', 'dict-links'].forEach((id) => ($(id).hidden = true));
  $('thai-box').hidden = false;
  $('thai-from').textContent = thai;
  $('thai-options').innerHTML = '';
  $('gt-link').href = 'https://translate.google.com/?sl=th&tl=en&text=' + encodeURIComponent(thai);
  $('search-status').textContent = 'Finding the English word…';
  let options = [];
  try {
    const r = await fetch('https://api.mymemory.translated.net/get?langpair=th|en&q=' + encodeURIComponent(thai));
    const data = await r.json();
    const main = data.responseData?.translatedText;
    options = [main, ...(data.matches || []).map((m) => m.translation)]
      .filter((t) => t && !THAI.test(t) && !/MYMEMORY WARNING|QUERY LENGTH/i.test(t))
      .map((t) => t.replace(/[.。]+$/, '').trim().toLowerCase());
  } catch { /* handled below */ }
  options = [...new Set(options)].slice(0, 4);
  if (thaiSource !== thai) return;
  if (!options.length) {
    $('search-status').textContent = 'Could not translate. Use Google Translate below, then type the English word.';
    return;
  }
  $('search-status').textContent = 'Tap the English word you want to learn:';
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
  if (words.some((w) => w.word === word) && !confirm(`"${word}" is already in your list. Add it again?`)) return;
  draft = { word, img: null, thai: thaiSource };
  $('results').innerHTML = '';
  $('save-row').hidden = true;
  $('def-box').hidden = true;
  $('pick-hint').hidden = true;
  $('own-image').hidden = false;
  $('cam-link').href = 'https://dictionary.cambridge.org/dictionary/learner-english/' + encodeURIComponent(word.replace(/\s+/g, '-'));
  $('oxf-link').href = 'https://www.oxfordlearnersdictionaries.com/search/english/?q=' + encodeURIComponent(word);
  $('dict-links').hidden = false;
  $('google-link').href = 'https://www.google.com/search?tbm=isch&q=' + encodeURIComponent(word);
  $('search-status').textContent = 'Searching…';
  $('thai-options').innerHTML = '';

  const [def, imgs] = await Promise.all([fetchDefinition(word), fetchImages(word)]);
  if (draft?.word !== word) return; // a newer search started
  if (def) {
    Object.assign(draft, def);
    $('def-word').textContent = word;
    $('def-phon').textContent = def.phonetic || '';
    $('def-text').textContent = def.def || '';
    $('def-ex').textContent = def.example ? `"${def.example}"` : '';
    $('def-box').hidden = false;
  }
  if (!imgs.length) {
    $('search-status').textContent = 'No pictures found. Use your own picture below.';
    $('own-image').open = true;
    return;
  }
  $('search-status').textContent = '';
  $('pick-hint').hidden = false;
  imgs.forEach((im) => {
    const el = document.createElement('img');
    el.src = im.thumb; el.alt = word; el.loading = 'lazy';
    el.onerror = () => el.remove();
    el.addEventListener('click', () => {
      document.querySelectorAll('#results img').forEach((x) => x.classList.remove('selected'));
      el.classList.add('selected');
      choose(im.thumb, im.credit);
    });
    $('results').appendChild(el);
  });
}

async function fetchDefinition(word) {
  // Free English-English dictionary (keeps the meaning in English).
  try {
    const r = await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(word));
    if (!r.ok) return null;
    const data = await r.json();
    const entry = data[0];
    const phonetic = entry.phonetic || (entry.phonetics || []).map((p) => p.text).find(Boolean) || '';
    for (const m of entry.meanings || []) {
      for (const d of m.definitions || []) {
        if (d.definition) return { phonetic, def: `(${m.partOfSpeech}) ${d.definition}`, example: d.example || findExample(entry) };
      }
    }
    return { phonetic };
  } catch { return null; }
}
function findExample(entry) {
  for (const m of entry.meanings || []) for (const d of m.definitions || []) if (d.example) return d.example;
  return '';
}

async function fetchImages(word) {
  const [ov, wm] = await Promise.all([openverse(word), wikimedia(word)]);
  const seen = new Set();
  return [...ov, ...wm].filter((i) => !seen.has(i.thumb) && seen.add(i.thumb)).slice(0, 15);
}
async function openverse(word) {
  // Openverse: openly licensed images, no API key needed.
  try {
    const r = await fetch(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(word)}&page_size=12&mature=false`);
    if (!r.ok) return [];
    const data = await r.json();
    return (data.results || []).map((x) => ({
      thumb: x.thumbnail || x.url,
      credit: [x.title, x.creator, x.license && 'CC ' + x.license.toUpperCase()].filter(Boolean).join(' · '),
    }));
  } catch { return []; }
}
async function wikimedia(word) {
  // Wikimedia Commons file search, no API key needed.
  try {
    const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*' +
      '&generator=search&gsrnamespace=6&gsrlimit=9&gsrsearch=' + encodeURIComponent(word + ' filetype:bitmap') +
      '&prop=imageinfo&iiprop=url&iiurlwidth=400';
    const r = await fetch(url);
    if (!r.ok) return [];
    const data = await r.json();
    return Object.values(data.query?.pages || {})
      .map((p) => ({ thumb: p.imageinfo?.[0]?.thumburl, credit: 'Wikimedia Commons: ' + p.title }))
      .filter((x) => x.thumb);
  } catch { return []; }
}

function choose(src, credit) {
  draft.img = src; draft.credit = credit || '';
  $('chosen-img').src = src;
  $('save-row').hidden = false;
}

$('url-input').addEventListener('change', (e) => {
  const v = e.target.value.trim();
  if (v && draft) choose(v, 'My link');
});
$('file-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file || !draft) return;
  // Shrink the photo so it fits in browser storage.
  choose(await resizeImage(file, 480), 'My photo');
});
function resizeImage(file, max) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.7));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

$('save-btn').addEventListener('click', () => {
  if (!draft?.img) return;
  words.push({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    word: draft.word, def: draft.def || '', example: draft.example || '', phonetic: draft.phonetic || '',
    img: draft.img, credit: draft.credit || '',
    thai: draft.thai || '', memory: $('memory-input').value.trim(), sentence: $('sentence-input').value.trim(),
    box: 0, due: today(), added: today(), reviews: 0,
  });
  if (!saveWords()) { words.pop(); return; }
  $('search-status').textContent = `Saved "${draft.word}". It's in today's practice.`;
  draft = null; thaiSource = ''; $('thai-box').hidden = true;
  $('word-input').value = ''; $('url-input').value = ''; $('memory-input').value = ''; $('sentence-input').value = ''; $('file-input').value = '';
  $('results').innerHTML = '';
  ['save-row', 'def-box', 'pick-hint', 'own-image', 'dict-links'].forEach((id) => ($(id).hidden = true));
  $('word-input').focus();
});

// ---------- word list ----------
function renderWords() {
  $('words-count').textContent = `${words.length} word${words.length === 1 ? '' : 's'}`;
  const list = $('word-list');
  list.innerHTML = '';
  [...words].sort((a, b) => a.word.localeCompare(b.word)).forEach((w) => {
    const li = document.createElement('li');
    const img = document.createElement('img'); img.src = w.img; img.alt = w.word;
    const info = document.createElement('div'); info.className = 'info';
    const strong = document.createElement('strong'); strong.textContent = w.word;
    const small = document.createElement('small');
    small.textContent = ` · level ${w.box + 1}/${INTERVALS.length} · next ${w.due}`;
    const def = document.createElement('div'); def.textContent = w.def; def.className = 'muted';
    info.append(strong, small, def);
    const del = document.createElement('button'); del.textContent = 'Delete';
    del.addEventListener('click', () => {
      if (!confirm(`Delete "${w.word}"?`)) return;
      words = words.filter((x) => x.id !== w.id); saveWords(); renderWords();
    });
    li.append(img, info, del);
    list.appendChild(li);
  });
}

// ---------- settings ----------
function renderSettings() {
  $('daily-range').value = settings.daily;
  $('daily-val').textContent = settings.daily;
}
$('daily-range').addEventListener('input', (e) => {
  settings.daily = Number(e.target.value);
  $('daily-val').textContent = settings.daily;
  save(SETTINGS_KEY, settings);
});
$('export-btn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ words, settings }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `word-pictures-backup-${today()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$('import-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.words)) throw new Error('No word list in this file');
    if (!confirm(`Replace your ${words.length} words with ${data.words.length} words from the backup?`)) return;
    words = data.words; saveWords();
    if (data.settings) { settings = Object.assign(settings, data.settings); save(SETTINGS_KEY, settings); }
    $('settings-status').textContent = 'Backup restored.';
    renderSettings();
  } catch (err) { $('settings-status').textContent = 'Could not read backup: ' + err.message; }
  e.target.value = '';
});

// ---------- daily habits (the video's strategies) ----------
const HABITS_KEY = 'wp.habits.v1';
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
  const ul = $('habits'); ul.innerHTML = '';
  HABITS.forEach(([title, tip], i) => {
    const li = document.createElement('li');
    const label = document.createElement('label');
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = done.includes(i);
    cb.addEventListener('change', () => {
      const set = new Set(load(HABITS_KEY, {})[today()] || []);
      cb.checked ? set.add(i) : set.delete(i);
      save(HABITS_KEY, { [today()]: [...set] }); // keep only today
    });
    const txt = document.createElement('span');
    txt.textContent = title;
    const small = document.createElement('small'); small.textContent = tip;
    txt.appendChild(small);
    label.append(cb, txt); li.appendChild(label); ul.appendChild(li);
  });
}

// ---------- start ----------
renderPracticeStart();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
