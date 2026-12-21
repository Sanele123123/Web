'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const css=fs.readFileSync('docs/css/styles.css','utf8');
assert.match(css,/color-scheme:only light/);
const workspaceCss=fs.readFileSync('docs/css/workspace-light.css','utf8');
assert.match(workspaceCss,/color-scheme:\s*only light/);
assert.doesNotMatch(workspaceCss,/@import|url\(|prefers-color-scheme|data-theme|theme-toggle/);
assert.doesNotMatch(css,/prefers-color-scheme|data-theme|theme-toggle/);
for(const page of ['index','login','dashboard']){
 const html=fs.readFileSync('docs/'+page+'.html','utf8');
 assert.match(html,/styles\.css\?v=16[\s\S]*workspace-light\.css\?v=1/);
 assert.match(html,/workspace-theme\.css[\s\S]*workspace-theme\.js[\s\S]*id="themeToggle"/);
 const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(x=>x[1]);
 assert.equal(new Set(ids).size,ids.length,page+' duplicate IDs');
 for(const [,id] of html.matchAll(/(?:href="#|\sfor=")([^"]+)"/g))assert.ok(ids.includes(id),page+' missing #'+id);
 for(const [,link] of html.matchAll(/(?:href|src)="([^"#?]+)(?:\?[^"]*)?"/g)){
   if(/^(?:https?:|mailto:|tel:)/.test(link))continue;
   assert.ok(fs.existsSync('docs/'+link),page+' missing '+link);
 }
}
const home=fs.readFileSync('docs/index.html','utf8');
assert.match(home,/Fictional quote planner example[\s\S]*href="#example"/);
console.log('PASS light baseline and dark switch, all three pages, unique IDs, label and link targets, and stylesheet cache bump');
