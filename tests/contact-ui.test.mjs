import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';
const source = readFileSync(new URL('../assets/site.js', import.meta.url), 'utf8');
function setup(query = '', outcome = 'success', valid = true) {
  let submit, timer, calls = 0, resets = 0;
  const fields = { name: 'Test visitor', email: 'test@example.com', message: 'Please keep this message.', projectType: {value:''} };
  const options = ['Film & television', 'Audio & podcasts', 'Publishing & social', 'Collaboration'].map(value => ({value,checked:false}));
  const status = {}, button = {innerHTML:'Send',disabled:false};
  const form = {elements:{message:{value:fields.message},projectType:fields.projectType},reportValidity:()=>valid,
    querySelector:()=>button,querySelectorAll:()=>options,addEventListener:(_,fn)=>submit=fn,
    setAttribute(){},removeAttribute(){},reset(){resets++;this.elements.message.value='';}};
  vm.runInNewContext(source, {document:{getElementById:id=>id==='contactForm'?form:status},
    window:{location:{search:query}},URLSearchParams,AbortController,
    FormData: class { *[Symbol.iterator]() { yield* Object.entries({...fields,message:form.elements.message.value}); } },
    setTimeout:fn=>(timer=fn,1),clearTimeout(){},fetch:async()=>{
      calls++;
      if(outcome==='timeout'){timer();const error=new Error();error.name='AbortError';throw error;}
      if(outcome==='network')throw new TypeError('Offline');
      if(outcome==='malformed')return {json:async()=>{throw new SyntaxError();}};
      return {ok:outcome==='success',status:outcome==='rate'?429:outcome==='success'?200:500,json:async()=>({success:outcome==='success'})};
    }});
  return {form,options,status,button,submit:()=>submit({preventDefault(){}}),stats:()=>({calls,resets})};
}
test('all production prefills and project categories survive initialization',()=>{
  for(const project of ['Orion’s Kin','The Everyday Executive','Business Agility Now','The Adam Mattis Show','Agile Amp’ed']) {
    const ui=setup('?project='+encodeURIComponent(project));
    assert.equal(ui.form.elements.message.value,`I’d like to learn more about ${project}.\n\n`);
    assert.equal(ui.form.elements.projectType.value,'Collaboration');
  }
  for(const [type,label] of [['film','Film & television'],['audio','Audio & podcasts'],['publishing','Publishing & social']]) {
    assert.equal(setup('?type='+type).options.find(o=>o.checked)?.value,label);
  }
  assert.equal(setup('?project=unknown').form.elements.message.value,'Please keep this message.');
});
test('invalid required fields prevent delivery',async()=>{
  const ui=setup('', 'success', false);await ui.submit();assert.equal(ui.stats().calls,0);
});
test('successful submission gives feedback, resets fields and restores submit control',async()=>{
  const ui=setup();await ui.submit();assert.equal(ui.stats().resets,1);assert.match(ui.status.textContent,/Message sent/);assert.equal(ui.button.disabled,false);
});
test('provider, network, malformed response, rate limit and timeout failures keep entered messages',async()=>{
  for(const outcome of ['provider','network','malformed','rate','timeout']) {
    const ui=setup('',outcome);await ui.submit();
    assert.equal(ui.stats().resets,0,outcome);assert.equal(ui.form.elements.message.value,'Please keep this message.');
    assert.equal(ui.button.disabled,false);assert.match(ui.status.textContent,/info@mattisco\.com/);
    if(outcome==='timeout')assert.match(ui.status.textContent,/timed out/);
    if(outcome==='rate')assert.match(ui.status.textContent,/wait a few minutes/);
  }
});
