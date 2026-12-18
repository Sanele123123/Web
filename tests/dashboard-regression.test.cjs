"use strict";
const fs = require("node:fs");
const path = require("node:path");

async function run(read) {
  const dash = read("docs/js/dashboard.js"), metrics = read("docs/js/numbers.js");
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  const section=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)+1));
  let results=[];
  const report=(name)=>results.push(name);
  const helper=section(dash,"function saveStatus(","quoteForm.addEventListener");
  const lead=section(dash,"function changeLeadStatus(","var leadForm");
  for (const kind of ["quote", "lead"]) {
    for (const mode of ["success","zero rows","database error","network error"]) {
      const initial=kind==="quote"?"sent":"new";
      const desired=kind==="quote"?"followed_up":"contacted";
      const record={id:"test",status:initial}, select={value:desired,disabled:false}, msg={textContent:""};
      let reloads=0, filters=[], payload;
      const db={from(table){filters.push(["table",table]); return {
        update(v){payload=v;return this},eq(k,v){filters.push([k,v]);return this},
        is(k,v){filters.push([k,v]);return this},
        select(){return mode==="network error"?Promise.reject(Error("Offline")):Promise.resolve(mode==="success"?{data:[{id:"test"}],error:null}:mode==="zero rows"?{data:[],error:null}:{data:null,error:{message:"Denied"}})}
      }}};
      let reload=()=>{reloads++;return Promise.resolve()};
      const f=new Function("db","quoteMsg","leadMsg","todayISO","loadQuotes","loadLeads",helper+lead+"\nreturn "+(kind==="quote"?"changeQuoteStatus":"changeLeadStatus"))(db,msg,msg,()=>"2026-12-18",reload,reload);
      const promise=f(record,select);
      check(select.disabled,"must disable picker during write");
      await promise;
      check(!select.disabled,"must reenable picker");
      check(filters.some(x=>x[0]==="status"&&x[1]===initial),"expected-state guard absent");
      check(filters.some(x=>x[0]==="deleted_at"&&x[1]===null),"bin guard absent");
      if(mode==="success"){
        check(record.status===desired&&reloads===1&&!msg.textContent,"success not applied");
        if(kind==="quote")check(payload.last_followup_on==="2026-12-18","follow-up date lost");
      }else check(select.value===initial&&record.status===initial&&reloads===0&&msg.textContent,"failure shown as success");
      report(kind+" status — "+mode);
    }
  }
  const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve()};
  function deferred(){let resolve,reject;const promise=new Promise((r,j)=>{resolve=r;reject=j});return {resolve,reject,promise};}
  function element(tag) {
    const handlers={},children=[],classes=new Set();
    return {tag,value:"",textContent:"",disabled:false,hidden:false,children,handlers,parentNode:{hidden:false},
      classList:{add:x=>classes.add(x),remove:x=>classes.delete(x),contains:x=>classes.has(x)},
      style:{},clientWidth:720,replaceChildren(){children.length=0;this.value=""},
      appendChild(c){children.push(c);if(tag==="nBusiness"&&(c.selected||!this.value))this.value=c.value;return c},
      setAttribute(){},addEventListener(e,f){handlers[e]=f},focus(){},scrollIntoView(){},reset(){this.resets=(this.resets||0)+1}};
  }
  const map=new Map(), get=id=>{if(!map.has(id))map.set(id,element(id));return map.get(id)};
  const document={getElementById:get,createElement:element,createElementNS:(ns,t)=>element(t),addEventListener(){}};
  const pending=[],writes=[],window={addEventListener(){},confirm(){return true}};
  const db={from(table){
    return {table,select(){return this},eq(k,v){this[k]=v;return this},order(){
      if(table==="businesses")return Promise.resolve({data:[{id:"A",name:"Business A"},{id:"B",name:"Business B"}]});
      const d=deferred();pending.push({businessId:this.business_id,...d});return d.promise},
      upsert(payload){const d=deferred();writes.push({payload,...d});return d.promise},
      delete(){throw Error("Unexpected delete")}
    };
  }};
  new Function("window","document","db","requestAnimationFrame",metrics)(window,document,db,()=>{});
  window.initNumbers({isOwner:true,businessId:"A"});await flush();
  check(pending.length===1&&pending[0].businessId==="A","initial business A not queried");
  const selector=get("nBusiness");
  selector.value="B";selector.handlers.change();await flush();
  check(pending.length===2&&pending[1].businessId==="B","business switch did not request B");
  check(get("numbersRows").children.length===0&&get("numbersForm").resets===1,"stale rows/form not reset");
  pending[1].resolve({data:[{id:"B-row",period:"2026-12-01",revenue:20,costs:4,notes:"B only"}]});await flush();
  check(get("numbersRows").children[0].children[4].textContent==="B only","B did not render");
  pending[0].resolve({data:[{id:"A-row",period:"2026-11-01",revenue:10,costs:1,notes:"A only"}]});await flush();
  check(get("numbersRows").children[0].children[4].textContent==="B only","delayed A response overwrote B");
  report("business A→B — delayed A response ignored");
  get("nMonth").value="2026-12";get("nSales").value="25";get("nCosts").value="5";
  get("numbersForm").handlers.submit({preventDefault(){}});await flush();
  check(writes.length===1&&writes[0].payload.business_id==="B","write must target selected business at submission");
  selector.value="A";selector.handlers.change();await flush();
  pending.at(-1).resolve({data:[]});await flush();
  const resetBefore=get("numbersForm").resets;
  const loadsBefore=pending.length;
  writes[0].resolve({error:null});await flush();
  check(get("numbersForm").resets===resetBefore&&pending.length===loadsBefore&&!get("numbersMsg").textContent,"old business save reset/refreshed current form");
  report("business B→A — pending B save does not change A form");
  return results;
}

const root = path.resolve(__dirname, "..");
run(p => fs.readFileSync(path.join(root,p),"utf8")).then(results=>{for(const r of results)console.log("PASS "+r);console.log(results.length+" regression tests passed.");}).catch(error=>{console.error(error);process.exitCode=1;});
