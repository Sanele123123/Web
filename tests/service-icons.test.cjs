'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const home=fs.readFileSync('docs/index.html','utf8');
const cards=[...home.matchAll(/<li class="service">([\s\S]*?)<\/li>/g)].map(m=>m[1]);
assert.equal(cards.length,4);
for(const card of cards) {
 assert.match(card,/<span class="service-icon"><svg aria-hidden="true" focusable="false"/);
 assert.match(card,/stroke="currentColor"/);
 assert.doesNotMatch(card,/<(?:img|use|image|script)\b/);
 assert.match(card,/<h3>[^<]+<\/h3>/);
}
assert.match(fs.readFileSync('docs/licenses/tabler-icons.txt','utf8'),/MIT License[\s\S]*Paweł Kuna/);
assert.match(home,/workspace-theme\.css\?v=2/);
console.log('PASS four decorative inline icons, labels preserved, MIT notice included');
