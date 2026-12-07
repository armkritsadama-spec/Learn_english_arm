const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const types = { js: 'text/javascript', css: 'text/css', png: 'image/png', json: 'application/json', html: 'text/html' };
const srv = http.createServer((q, r) => {
  let u = q.url.split('?')[0]; if (u.endsWith('/')) u += 'index.html';
  const p = path.join(root, u);
  fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': types[p.split('.').pop()] || 'text/plain' }); r.end(d); });
}).listen(8124);
const png = fs.readFileSync(root + '/app/icon-512.png');
const B = 'http://localhost:8124/app/';
let fail = 0; const pixabayCalls = [], openverseCalls = []; const check = (name, ok, extra = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + name, extra); if (!ok) fail++; };

async function mocks(p, opt = {}) {
  await p.route('https://api.dictionaryapi.dev/**', (r) => r.request().url().includes('rain')
    ? r.fulfill({ json: [{ phonetic: '/reɪn/', meanings: [{ partOfSpeech: 'noun', definitions: [{ definition: 'Water that falls from clouds.' }] }, { partOfSpeech: 'verb', definitions: [{ definition: 'To fall as rain.', example: 'It rained all day.' }] }] }] })
    : r.fulfill({ status: 404, json: { title: 'No Definitions Found' } }));
  await p.route('https://api.datamuse.com/**', (r) => opt.noDatamuse ? r.abort() : r.fulfill({ json: r.request().url().includes('sp=karisma') ? [{ word: 'charisma', score: 900 }, { word: 'karisma', score: 10 }] : [], headers: { 'Access-Control-Allow-Origin': '*' } }));
  await p.route('https://en.wiktionary.org/**', (r) => r.request().url().includes('break_the_ice')
    ? r.fulfill({ json: { en: [{ partOfSpeech: 'Verb', language: 'English', definitions: [{ definition: '(<i>idiomatic</i>) To do something to <a href="/wiki/x">relax</a> people.', parsedExamples: [{ example: 'He told a joke to <b>break the ice</b>.' }] }, { definition: '' }] }] }, headers: { 'Access-Control-Allow-Origin': '*' } })
    : r.fulfill({ status: 404, json: {} }));
  await p.route('https://api.openverse.org/**', (r) => { openverseCalls.push(decodeURIComponent(r.request().url())); return opt.noImages ? r.fulfill({ json: { results: [] } }) : r.fulfill({ json: { results: [1, 2, 3].map((i) => ({ thumbnail: 'https://img.test/o' + i + '.png', title: 't' + i, creator: 'c', license: 'by' })) } }); });
  await p.route('https://commons.wikimedia.org/**', (r) => opt.noImages ? r.fulfill({ status: 500, body: '' }) : r.fulfill({ json: { query: { pages: { a: { index: 1, title: 'File:A.jpg', imageinfo: [{ thumburl: 'https://img.test/w1.png' }] } } } } }));
  await p.route('https://en.wikipedia.org/**', (r) => opt.noImages ? r.fulfill({ json: {} }) : r.fulfill({ json: { query: { pages: { 1: { index: 1, title: 'Rain', thumbnail: { source: 'https://img.test/wp.png' } } } } } }));
  await p.route('https://api.iconify.design/search**', (r) => opt.noImages ? r.fulfill({ json: { icons: [] } }) : r.fulfill({ json: { icons: ['noto:cloud-with-rain', 'twemoji:umbrella'] } }));
  await p.route('https://api.iconify.design/*/*.svg**', (r) => r.fulfill({ body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="#39f"/></svg>', contentType: 'image/svg+xml', headers: { 'Access-Control-Allow-Origin': '*' } }));
  await p.route('https://pixabay.com/api/**', (r) => { pixabayCalls.push(r.request().url()); r.fulfill({ json: { hits: opt.noImages ? [] : [{ webformatURL: 'https://img.test/px_640.png', user: 'u1' }] }, headers: { 'Access-Control-Allow-Origin': '*' } }); });
  await p.route('https://img.test/**', (r) => r.fulfill({ body: png, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' } }));
  await p.route('https://broken.test/**', (r) => r.fulfill({ status: 404, body: '' }));
  await p.route('https://api.mymemory.translated.net/**', (r) => opt.noTranslate ? r.fulfill({ status: 500, body: 'x' }) : r.fulfill({ json: { responseData: { translatedText: 'Special administrative region.' }, matches: [{ translation: 'special administrative zone' }, { translation: 'เขต' }, { translation: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS' }] } }));
}

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block', reducedMotion: 'reduce' }); // no animations: stable screenshots
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errs.push(m.text()));
  p.on('dialog', (d) => d.accept());
  await mocks(p);

  await p.goto(B); await p.waitForTimeout(400);
  check('welcome on first use', await p.isVisible('#welcome') && await p.isHidden('#practice-start'));
  await p.screenshot({ path: path.join(__dirname, 'screens', 'welcome.png') });
  await p.click('#welcome-add');
  check('welcome button opens Add', await p.isVisible('#search-form'));
  // 1. migration from v1 localStorage
  await p.evaluate(() => localStorage.setItem('wp.words.v1', JSON.stringify([{ id: 'old1', word: 'apple', def: '(noun) fruit', img: 'https://img.test/old.png', box: 0, due: '2000-01-01', reviews: 0 }])));
  await p.reload(); await p.waitForTimeout(800);
  check('migrates old words', (await p.textContent('#due-number')) === '1' && (await p.textContent('#badge')) === '1');
  const migrated = await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('word-pictures'); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get('words'); g.onsuccess = () => res(g.result); }; }));
  check('old picture copied into storage', migrated[0].img.startsWith('data:image/jpeg'));
  check('old localStorage key removed', await p.evaluate(() => localStorage.getItem('wp.words.v1') === null));

  // 2. add English word, picture stored locally
  await p.click('nav button[data-tab=add]');
  check('clear button hidden when word box is empty', await p.isHidden('#word-clear'));
  await p.fill('#word-input', 'tuque');
  check('clear button shown when word box has text', await p.isVisible('#word-clear'));
  await p.click('#word-clear');
  check('clear button empties the box and keeps focus', (await p.inputValue('#word-input')) === '' && await p.evaluate(() => document.activeElement.id === 'word-input') && await p.isHidden('#word-clear'));
  await p.fill('#word-input', '  Rain '); await p.click('#search-form button.primary');
  await p.waitForSelector('#results img');
  check('groups: wikipedia, icons, more photos', JSON.stringify(await p.locator('.group-title').allTextContents()) === JSON.stringify(['Wikipedia (the real thing)', 'Icons (good for feelings and actions)', 'More photos']), JSON.stringify(await p.locator('.group-title').allTextContents()));
  check('no pixabay call without key', pixabayCalls.length === 0);
  const senses = await p.locator('#def-list li').allTextContents();
  check('meanings: noun and verb', senses.length === 2 && senses[0] === 'noun Water that falls from clouds.' && senses[1].startsWith('verb To fall as rain.'), JSON.stringify(senses));
  check('example under its meaning', (await p.textContent('#def-list li:nth-child(2) .example')).includes('rained'));
  check('source shown', (await p.textContent('#def-source')) === 'From Free Dictionary');
  check('no spelling help for a real word', await p.isHidden('#suggest'));
  check('oxford button', (await p.getAttribute('#oxf-link', 'href')).endsWith('?q=rain') && await p.isVisible('#oxf-link'));
  check('cambridge link', (await p.getAttribute('#cam-link', 'href')).endsWith('/learner-english/rain'));
  await p.locator('#results img').nth(0).click();
  await p.screenshot({ path: path.join(__dirname, 'screens', 'add.png'), fullPage: true });
  const chips = await p.locator('#ideas .chip').allTextContents();
  check('sentence ideas shown', chips[0] === 'It rained all day.' && chips.includes('I can see the rain.'), JSON.stringify(chips));
  check('situation prompt shown', (await p.textContent('#situation')).includes('Picture the rain'));
  await p.locator('#ideas .chip').first().click();
  check('tap idea fills sentence', (await p.inputValue('#sentence-input')) === 'It rained all day.');
  await p.fill('#memory-input', 'Drops on my window');
  await p.click('#save-btn'); await p.waitForFunction(() => document.querySelector('#search-status').textContent.includes('Saved'));
  const w2 = await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('word-pictures'); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get('words'); g.onsuccess = () => res(g.result); }; }));
  const rain = w2.find((w) => w.word === 'Rain');
  check('word keeps original case, trimmed', !!rain);
  check('new picture stored as small jpeg', rain.img.startsWith('data:image/jpeg') && rain.img.length < 120000, 'size ' + rain.img.length);
  check('form reset after save', (await p.inputValue('#word-input')) === '' && await p.isHidden('#save-row'));
  check('practise-now shown after save', await p.isVisible('#practise-now'));
  check('badge updated', (await p.textContent('#badge')) === '2');

  // 3. duplicate check (case-insensitive) -> dialog accepted, still works
  // 4. phrase with no dictionary entry
  await p.fill('#word-input', "I don't know"); await p.click('#search-form button.primary');
  await p.waitForSelector('#results img');
  check('phrase: no def box', await p.isHidden('#def-box'));
  check('contraction is not a spelling mistake', await p.isHidden('#suggest'));
  await p.locator('#results img').nth(1).click(); await p.click('#save-btn');
  await p.waitForFunction(() => document.querySelector('#search-status').textContent.includes('Saved'));

  // 4b. spelling help: karisma -> charisma
  await p.fill('#word-input', 'karisma'); await p.click('#search-form button.primary');
  await p.waitForSelector('#suggest:not([hidden])');
  const sug = await p.locator('#suggest-options button').allTextContents();
  check('did you mean: charisma first', sug[0] === 'charisma' && !sug.includes('karisma'), JSON.stringify(sug));
  await p.screenshot({ path: path.join(__dirname, 'screens', 'suggest.png'), fullPage: true });
  await p.locator('#suggest-options button').first().click();
  await p.waitForFunction(() => document.querySelector('#word-input').value === 'charisma' && document.querySelector('#suggest').hidden);
  check('tap suggestion searches it', true);
  // 4c. idiom from Wiktionary
  await p.fill('#word-input', 'break the ice'); await p.click('#search-form button.primary');
  await p.waitForSelector('#def-box:not([hidden])');
  const ice = await p.locator('#def-list li').allTextContents();
  check('phrase meaning from Wiktionary, HTML removed', ice.length === 1 && ice[0] === 'verb (idiomatic) To do something to relax people."He told a joke to break the ice."', JSON.stringify(ice));
  check('wiktionary source', (await p.textContent('#def-source')) === 'From Wiktionary');
  await p.screenshot({ path: path.join(__dirname, 'screens', 'phrase.png'), fullPage: true });
  // 4d. short sentence with a typo
  openverseCalls.length = 0;
  await p.fill('#word-input', 'I am lerning English every day.'); await p.click('#search-form button.primary');
  await p.waitForSelector('#suggest:not([hidden])');
  check('sentence fixed word by word', (await p.textContent('#suggest-options button')) === 'I am learning English every day.', await p.textContent('#suggest-options button'));
  check('sentence pictures use main words', openverseCalls.some((u) => u.includes('q=lerning english every&')), JSON.stringify(openverseCalls));
  await p.waitForSelector('#results img');
  await p.locator('#results img').first().click();
  check('sentence idea: no starters, a situation', (await p.locator('#ideas .chip').count()) === 0 && (await p.textContent('#situation')).includes('When would you say this'));
  await p.click('#save-btn'); await p.waitForFunction(() => document.querySelector('#search-status').textContent.includes('Saved'));
  await p.screenshot({ path: path.join(__dirname, 'screens', 'sentence-saved.png') });

  // 5. Thai flow
  await p.fill('#word-input', 'เขตปกครองพิเศษ'); await p.click('#search-form button.primary');
  await p.waitForSelector('#thai-options button');
  const opts = await p.locator('#thai-options button').allTextContents();
  check('thai options filtered', JSON.stringify(opts) === JSON.stringify(['special administrative region', 'special administrative zone']), JSON.stringify(opts));
  await p.locator('#thai-options button').first().click();
  await p.waitForSelector('#results img'); await p.locator('#results img').first().click(); await p.click('#save-btn');
  await p.waitForFunction(() => document.querySelector('#search-status').textContent.includes('Saved'));

  // 6. own picture via file upload
  await p.fill('#word-input', 'cup'); await p.click('#search-form button.primary'); await p.waitForSelector('#results img');
  await p.setInputFiles('#file-input', root + '/app/icon-512.png');
  await p.waitForSelector('#save-row:not([hidden])');
  check('own photo shrunk', (await p.getAttribute('#chosen-img', 'src')).startsWith('data:image/jpeg'));
  await p.click('#save-btn'); await p.waitForFunction(() => document.querySelector('#search-status').textContent.includes('Saved'));

  // 6b. Pixabay with key, icon saved as picture
  await p.click('nav button[data-tab=settings]');
  await p.fill('#pixabay-key', 'TESTKEY'); await p.press('#pixabay-key', 'Enter'); await p.locator('#daily-range').focus();
  check('pixabay key saved', (await p.textContent('#pixabay-status')).includes('saved'));
  await p.click('nav button[data-tab=add]');
  await p.fill('#word-input', 'umbrella'); await p.click('#search-form button.primary'); await p.waitForSelector('.group-title');
  check('pixabay group first', (await p.locator('.group-title').first().textContent()).startsWith('Pixabay') && pixabayCalls.some((u) => u.includes('key=TESTKEY')));
  await p.locator('.grid.icons img').first().click();
  await p.click('#save-btn'); await p.waitForFunction(() => document.querySelector('#search-status').textContent.includes('Saved'));
  const wsI = await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('word-pictures'); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get('words'); g.onsuccess = () => res(g.result); }; }));
  check('icon stored as jpeg copy', wsI.find((w) => w.word === 'umbrella').img.startsWith('data:image/jpeg'));
  await p.click('nav button[data-tab=words]');
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('word-pictures'); q.onsuccess = () => { const s = q.result.transaction('kv', 'readwrite').objectStore('kv'); const g = s.get('words'); g.onsuccess = () => { s.put(g.result.filter((w) => w.word !== 'umbrella'), 'words').onsuccess = res; }; }; }));
  // 7. practice incl. broken picture
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('word-pictures'); q.onsuccess = () => { const s = q.result.transaction('kv', 'readwrite').objectStore('kv'); const g = s.get('words'); g.onsuccess = () => { const ws = g.result; ws.push({ id: 'b', word: 'broken', def: '(noun) test clue', img: 'https://broken.test/x.png', box: 0, due: '2000-01-01' }); s.put(ws, 'words').onsuccess = res; }; }; }));
  await p.reload(); await p.waitForTimeout(500);
  check('due number', (await p.textContent('#due-number')) === '7', await p.textContent('#due-number'));
  await p.screenshot({ path: path.join(__dirname, 'screens', 'start.png'), fullPage: true });
  await p.click('#start-btn');
  let seen = [], brokenClue = false;
  for (let i = 0; i < 20 && await p.isVisible('#card'); i++) {
    await p.waitForTimeout(150);
    if ((await p.textContent('#card-hint')).includes('test clue')) brokenClue = true;
    if (i === 0) { check('progress text', (await p.textContent('#progress')) === '1 / 7', await p.textContent('#progress')); await p.screenshot({ path: path.join(__dirname, 'screens', 'card.png') }); }
    if (i === 1) await p.click('#card-img'); else await p.click('#reveal-btn');
    if (i === 1) await p.screenshot({ path: path.join(__dirname, 'screens', 'answer.png'), fullPage: true });
    check('your-turn situation in practice', (await p.textContent('#card-turn')).startsWith('💭 Your turn:'));
    const w = await p.textContent('#card-word');
    if (w === 'Rain') check('practice shows meanings list', (await p.locator('#card-def li').count()) === 2);
    const again = w === 'Rain' && !seen.includes('Rain');
    seen.push(w);
    check('no Thai in practice card', !/[฀-๿]/.test(await p.textContent('#card')));
    await p.click(again ? '#again-btn' : '#good-btn');
  }
  check('rain shown twice after Again', seen.filter((x) => x === 'Rain').length === 2, JSON.stringify(seen));
  check('broken picture shows English clue', brokenClue);
  check('done summary', (await p.textContent('#done-summary')) === 'You knew 6 of 7 words. 1 will come back tomorrow.', await p.textContent('#done-summary'));
  await p.click('#done-back');
  check('streak after practice', (await p.textContent('#streak')) === '🔥 1' && await p.isVisible('#streak'), await p.textContent('#streak'));
  check('greeting shown', /^Good (morning|afternoon|evening)/.test(await p.textContent('#greeting')), await p.textContent('#greeting'));
  check('streak counts days in a row', await p.evaluate(() => {
    save(DAYS_KEY, [addDays(-5), addDays(-2), addDays(-1)]); const notYetToday = streak(); // 2 (yesterday + day before)
    markPractised(); const withToday = streak(); // 3
    return notYetToday === 2 && withToday === 3;
  }));
  check('all-done card style', await p.locator('.today.all-done').count() === 1);
  check('nothing due after practice', (await p.textContent('#due-summary')).startsWith('All done') && await p.isHidden('#badge'));
  await p.click('nav button[data-tab=words]');
  check('word list count', (await p.textContent('#words-count')).startsWith('7 words'));
  await p.screenshot({ path: path.join(__dirname, 'screens', 'words.png'), fullPage: true });

  // 8. daily limit
  await p.click('nav button[data-tab=settings]');
  await p.waitForTimeout(300);
  check('storage info shown', (await p.textContent('#storage-info')).includes('MB'));
  await p.screenshot({ path: path.join(__dirname, 'screens', 'settings.png') });

  // 9. export / import round trip
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#export-btn')]);
  const file = await dl.path(); const exported = JSON.parse(fs.readFileSync(file, 'utf8'));
  check('export has all words', exported.words.length === 7);
  await p.setInputFiles('#import-input', file);
  await p.waitForFunction(() => document.querySelector('#settings-status').textContent.includes('restored'));
  check('import works', (await p.textContent('#settings-status')).includes('7 words'));

  // 10. failures
  const p2 = await ctx.newPage(); p2.on('dialog', (d) => d.accept()); p2.on('pageerror', (e) => errs.push(e.message));
  await mocks(p2, { noImages: true, noTranslate: true, noDatamuse: true });
  await p2.goto(B); await p2.click('nav button[data-tab=add]');
  await p2.fill('#word-input', 'zzz'); await p2.click('#search-form button.primary');
  await p2.waitForFunction(() => document.querySelector('#search-status').textContent.startsWith('No pictures'));
  check('no pictures -> own picture opened', await p2.evaluate(() => document.querySelector('#own-image').open));
  await p2.fill('#word-input', 'karisma'); await p2.click('#search-form button.primary');
  await p2.waitForSelector('#suggest:not([hidden])');
  check('spelling help works without Datamuse', (await p2.locator('#suggest-options button').first().textContent()) === 'charisma', await p2.locator('#suggest-options button').allTextContents().then(JSON.stringify));
  await p2.fill('#word-input', 'แมว'); await p2.click('#search-form button.primary');
  await p2.waitForFunction(() => document.querySelector('#search-status').textContent.startsWith('Could not translate'));
  check('translate failure message', true);
  check('no horizontal scroll', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  check('no JS errors', errs.length === 0, JSON.stringify(errs));

  // 11. offline with service worker
  const ctx2 = await b.newContext({ ...devices['iPhone 13'] });
  const p3 = await ctx2.newPage();
  await p3.goto(B); await p3.evaluate(() => navigator.serviceWorker.ready); await p3.reload(); await p3.waitForTimeout(500);
  await ctx2.setOffline(true); await p3.reload();
  check('opens offline', (await p3.textContent('h1')) === 'Word Pictures');
  await ctx2.setOffline(false);
  const p4 = await ctx2.newPage(); await p4.goto('http://localhost:8124/'); await p4.waitForURL(/\/app\//);
  check('root redirects to app', true);
  await b.close(); srv.close();
  console.log(fail ? `${fail} FAILED` : 'ALL PASSED');
})().catch((e) => { console.error(e); process.exit(1); });
