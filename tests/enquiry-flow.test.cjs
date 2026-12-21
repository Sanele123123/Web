'use strict';
const {readFileSync}=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm'),{test}=require('node:test');
const script=readFileSync('docs/js/enquiry.js','utf8');
function fixture(fetcher) {
  const ids=['enquiryForm','enqBtn','enqMessage','eName','eContact','eMessage','eWebsite'];
  const e=Object.fromEntries(ids.map(id=>[id,{
    value:'',disabled:false, attrs:{}, events:{}, 
    addEventListener(n,f){this.events[n]=f;}, setAttribute(n,v){this.attrs[n]=v;},
    hasAttribute(n){return n in this.attrs;},removeAttribute(n){delete this.attrs[n];},
    focus(){this.focused=true;}
  }]));
  e.enquiryForm.reset=()=>{e.eName.value=e.eContact.value=e.eMessage.value='';};
  let calls=[];
  vm.runInNewContext(script,{document:{getElementById:id=>e[id]},fetch:(...args)=>{calls.push(args);return fetcher(...args);}});
  const submit=()=>e.enquiryForm.events.submit({preventDefault(){}});
  const fill=(contact='learner@example.test')=>{e.eName.value=' Sample ';e.eContact.value=contact;e.eMessage.value=' Fictional enquiry ';};
  return {e,calls,submit,fill};
}
const response=(ok,status,data)=>({ok,status,json:async()=>data});
test('empty or invalid fields show accessible errors without a request',async()=>{
  const f=fixture(()=>{throw Error('unexpected request');});
  await f.submit();
  assert.equal(f.e.eName.attrs['aria-invalid'],'true');
  assert.equal(f.e.eName.attrs['aria-describedby'],'enqMessage');
  assert.equal(f.e.eName.focused,true);
  f.fill('not a contact');
  await f.submit();
  assert.equal(f.e.eContact.attrs['aria-invalid'],'true');
  f.e.eContact.events.input();
  assert.equal(f.e.eContact.hasAttribute('aria-invalid'),false);
  f.fill('+27 11 555 0100'); f.e.eMessage.value='';
  await f.submit();
  assert.equal(f.e.eMessage.focused,true);
  assert.equal(f.calls.length,0);
});
test('valid enquiry sends once, trims text, and resets only on confirmed success',async()=>{
  let resolve;
  const f=fixture(()=>new Promise(r=>{resolve=r;})); f.fill();
  const pending=f.submit();
  assert.equal(f.e.enqBtn.disabled,true);
  await f.submit();
  assert.equal(f.calls.length,1);
  assert.deepEqual(JSON.parse(f.calls[0][1].body),{name:'Sample',contact:'learner@example.test',message:'Fictional enquiry',website:''});
  resolve(response(true,201,{ok:true})); await pending;
  assert.equal(f.e.eMessage.value,'');
  assert.match(f.e.enqMessage.textContent,/received your enquiry/);
  assert.equal(f.e.enqBtn.disabled,false);
});
for(const [label,fetcher,error] of [
  ['rate limit',async()=>response(false,429,{ok:false}),/later/],
  ['response missing confirmation',async()=>response(true,200,{}),/couldn’t confirm/],
  ['server failure',async()=>response(false,500,{error:'private backend detail'}),/couldn’t confirm/],
  ['network failure',async()=>{throw Error('offline');},/couldn’t confirm/],
])test(label+' preserves input and restores the send control',async()=>{
  const f=fixture(fetcher); f.fill(); await f.submit();
  assert.equal(f.e.eMessage.value,' Fictional enquiry ');
  assert.equal(f.e.enqBtn.disabled,false);
  assert.match(f.e.enqMessage.textContent,error);
  assert.doesNotMatch(f.e.enqMessage.textContent,/private backend detail/);
});
