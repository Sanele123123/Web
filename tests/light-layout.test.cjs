'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const css=fs.readFileSync('docs/css/styles.css','utf8');
assert.match(css,/color-scheme:only light/);
assert.doesNotMatch(css,/prefers-color-scheme|data-theme|theme-toggle/);
for(const page of ['index','login','dashboard']){
 const html=fs.readFileSync('docs/'+page+'.html','utf8');
 assert.match(html,/styles\.css\?v=16/);
 assert.doesNotMatch(html,/themeToggle|theme\.js|data-theme|Dark mode/);
 const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(x=>x[1]);
 assert.equal(new Set(ids).size,ids.length,page+' duplicate IDs');
 for(const [,id] of html.matchAll(/(?:href="#|\sfor=")([^"]+)"/g))assert.ok(ids.includes(id),page+' missing #'+id);
 for(const [,link] of html.matchAll(/(?:href|src)="([^"#?]+)(?:\?[^"]*)?"/g)){
   if(/^(?:https?:|mailto:|tel:)/.test(link))continue;
   assert.ok(fs.existsSync('docs/'+link),page+' missing '+link);
 }
}
console.log('PASS light-only CSS, all three pages, unique IDs, label and link targets, and stylesheet cache bump');
