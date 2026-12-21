"use strict";
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
function element(initial=''){
  const handlers={}, cls=new Set(),attrs={};
  return {value:initial,textContent:'',hidden:false,disabled:false,dataset:{},focused:false,handlers,
    classList:{add:v=>cls.add(v),remove:v=>cls.delete(v),contains:v=>cls.has(v)},
    addEventListener:(name,fn)=>{handlers[name]=fn},focus(){this.focused=true},
    setAttribute(k,v){attrs[k]=v},getAttribute(k){return attrs[k]},removeAttribute(k){delete attrs[k]}};
}
function source(name){return fs.readFileSync(require('node:path').resolve(__dirname,'../docs/js',name),'utf8')}
const demo=Object.fromEntries(['demoMessage','demoResult','demoApprove','demoReset'].map(k=>[k,element()]));
demo.demoMessage.value='Sample initial';
vm.runInNewContext(source('demo.js'),{document:{getElementById:id=>demo[id]}});
demo.demoMessage.value='Edited sample';demo.demoApprove.handlers.click();assert.match(demo.demoResult.textContent,/No message was sent/);assert(demo.demoResult.classList.contains('is-ok'));
demo.demoMessage.handlers.input();assert.equal(demo.demoResult.textContent,'');assert(!demo.demoResult.classList.contains('is-ok'));
demo.demoReset.handlers.click();assert.equal(demo.demoMessage.value,'Sample initial');assert(demo.demoMessage.focused);
demo.demoMessage.value=' ';demo.demoApprove.handlers.click();assert.match(demo.demoResult.textContent,/Add a sample/);assert(!demo.demoResult.classList.contains('is-ok'));
console.log('PASS sample-only demo approval, edit, reset and validation');
function row(name,description,state){const control=element(state);return {hidden:false,control,cells:[{textContent:name,querySelector:()=>null},{textContent:description,querySelector:()=>null},{textContent:'All status options',querySelector:()=>control}],querySelector:()=>control};}
const elements={};for(const k of ['quotes','leads'])for(const tail of ['Filter','Search','Status','Matches','Clear'])elements[k+tail]=element();
const quotes=[row('Alex','Website','sent'),row('Jamie','Automation','accepted')],leads=[row('Morgan','Website','new'),row('Sam','Reports','contacted')];
elements.quoteRows=element();elements.quoteRows.rows=quotes;elements.leadRows=element();elements.leadRows.rows=leads;elements.clientsSection=element();elements.clientsSection.hidden=true;elements.clientsNav=element();
const observers=new Map(),nav=[element(),elements.clientsNav,element()];nav[0].setAttribute('href','#quotesSection');nav[1].setAttribute('href','#clientsSection');nav[2].setAttribute('href','#numbersSection');const location={hash:''},windowHandlers={};
const ctx={document:{getElementById:id=>elements[id],querySelectorAll:()=>nav},location,window:{addEventListener:(k,fn)=>windowHandlers[k]=fn},MutationObserver:class {constructor(fn){this.fn=fn}observe(node){observers.set(node,this.fn)}}};
vm.runInNewContext(source('workspace-ui.js'),ctx);
assert.equal(elements.quotesMatches.textContent,'2 of 2 records');elements.quotesSearch.value=' alex ';elements.quotesSearch.handlers.input();assert.equal(quotes[0].hidden,false);assert.equal(quotes[1].hidden,true);elements.quotesStatus.value='accepted';elements.quotesStatus.handlers.change();assert(quotes.every(r=>r.hidden));assert.match(elements.quotesMatches.textContent,/No matching records/);elements.quotesClear.handlers.click();assert(quotes.every(r=>!r.hidden));assert(elements.quotesSearch.focused);assert.equal(elements.quotesStatus.value,'');
elements.quotesStatus.value='sent';elements.quotesStatus.handlers.change();quotes[0].control.disabled=true;quotes[0].control.value='followed_up';elements.quoteRows.handlers.change();assert(!quotes[0].hidden);quotes[0].control.disabled=false;observers.get(elements.quoteRows)();assert(quotes[0].hidden);assert.equal(quotes[0].control.dataset.state,'followed_up');
elements.quotesClear.handlers.click();elements.quoteRows.rows=[];observers.get(elements.quoteRows)();assert(elements.quotesFilter.hidden);elements.quoteRows.rows=[row('New','Customer','sent')];observers.get(elements.quoteRows)();assert(!elements.quotesFilter.hidden);assert.equal(elements.quotesMatches.textContent,'1 of 1 records');
elements.leadsStatus.value='new';elements.leadsStatus.handlers.change();assert(!leads[0].hidden&&leads[1].hidden);elements.leadsClear.handlers.click();assert(leads.every(r=>!r.hidden));console.log('PASS quote and lead search, status, no matches, pending update, reset and row refresh');
assert(elements.clientsNav.hidden);elements.clientsSection.hidden=false;observers.get(elements.clientsSection)();assert(!elements.clientsNav.hidden);assert.equal(nav[0].getAttribute('aria-current'),'location');location.hash='#numbersSection';windowHandlers.hashchange();assert.equal(nav[2].getAttribute('aria-current'),'location');assert.equal(nav[0].getAttribute('aria-current'),undefined);console.log('PASS role-aware client navigation and active section');
