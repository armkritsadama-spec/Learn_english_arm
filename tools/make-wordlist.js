// Builds app/words.txt: about 63,000 common English words for the "Did you mean…?" spelling help.
// Source: SCOWL word lists (npm package "wordlist-english", levels 10–50 = common words).
// Run: npm pack wordlist-english && tar xzf wordlist-english-*.tgz && node tools/make-wordlist.js package
// Words are grouped by level (10 = most common). A line "#L35" starts a new level.
const fs = require('fs'), path = require('path');
const dir = path.resolve(process.argv[2] || 'package');
const LEVELS = [10, 20, 35, 40, 50];
const seen = new Set();
const out = [
  '# Common English words for spelling suggestions. From SCOWL (http://wordlist.aspell.net/).',
  '# Copyright 2000-2016 by Kevin Atkinson. Permission to use, copy, modify, distribute and sell these word',
  '# lists, the associated scripts, the output created from the scripts, and its documentation for any purpose',
  '# is hereby granted without fee, provided that the above copyright notice appears in all copies and that',
  '# both that copyright notice and this permission notice appear in supporting documentation. Kevin Atkinson',
  '# makes no representations about the suitability of this array for any purpose. It is provided "as is"',
  '# without express or implied warranty. Full notice: https://github.com/en-wl/wordlist/blob/master/scowl/Copyright',
];
for (const l of LEVELS) {
  out.push('#L' + l);
  for (const v of ['english', 'american', 'british']) {
    for (const w of JSON.parse(fs.readFileSync(path.join(dir, `${v}-words-${l}.json`), 'utf8'))) {
      const k = w.toLowerCase();
      if (!seen.has(k)) { seen.add(k); out.push(k); }
    }
  }
}
fs.writeFileSync(path.resolve(__dirname, '../app/words.txt'), out.join('\n') + '\n');
console.log('words:', seen.size);
