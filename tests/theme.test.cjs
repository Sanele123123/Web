'use strict';
const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
const src=fs.readFileSync('docs/js/theme.js','utf8');
function open(system, data, blocked=false) {
 const root={dataset:{}}, doc={}, win={}, control={hidden:true, data:{}, setAttribute(k,v){this.data[k]=v},addEventListener(k,v){this[k]=v}};
 const query={matches:system,addEventListener(k,v){this[k]=v}};
 const storage={getItem(k){if(blocked) throw Error();return data[k]},setItem(k,v){if(blocked) throw Error();data[k]=v}};
 vm.runInNewContext(src,{localStorage:storage,document:{documentElement:root,addEventListener(k,v){doc[k]=v},getElementById(){return control}},window:{matchMedia(){return query},addEventListener(k,v){win[k]=v}}});
 doc.DOMContentLoaded();
 return {root,control,query,win};
}
let data={}, a=open(true,data); assert.equal(a.root.dataset.theme,'dark');assert.equal(a.control.data['aria-pressed'],'true');assert.equal(a.control.hidden,false);
a.query.matches=false;a.query.change();assert.equal(a.root.dataset.theme,'light');a.control.click();assert.equal(data['accessible-intelligence-theme'],'dark');
let b=open(false,data);assert.equal(b.root.dataset.theme,'dark');b.control.click();assert.equal(b.root.dataset.theme,'light');
a.win.storage({key:'accessible-intelligence-theme',newValue:'light'});assert.equal(a.control.data['aria-pressed'],'false');
let c=open(false,{},true);c.control.click();assert.equal(c.root.dataset.theme,'dark');
for(const file of ['index','login','dashboard']){const html=fs.readFileSync('docs/'+file+'.html','utf8');assert.match(html,/<script src="js\/theme.js\?v=15"><\/script>[\s\S]+?styles.css\?v=15/);assert.equal((html.match(/id="themeToggle"/g)||[]).length,1);}
console.log('PASS theme: system light/dark, click, aria state, persistence, storage sync, blocked storage and all three entry points');
