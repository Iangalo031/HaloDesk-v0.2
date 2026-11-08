import {describe,it,expect,vi} from 'vitest';
import {conversationEvidence,renderConversation,answerTrace} from '@/lib/conversation-answer';
import {buildWebsiteKnowledge,websitePassages} from '@/lib/website-knowledge';
import {cases} from '../../evaluation/cases';
const evidence=[{id:'W1',text:'Mobile 310.555.0118. Office 310.555.0107. hello@example.org. Returns within 14 days.',url:'https://example.org/contact',label:'Contact'}];
const part=(text:string,kind='supported',ids=['W1'])=>({text,kind,evidence_ids:ids});
describe('shared answer transport (not a model intelligence benchmark)',()=>{
 it.each(['Puwede pong ibalik sa loob ng 14 araw.','Les retours sont acceptés sous 14 jours.','Se aceptan devoluciones en 14 días.'])('preserves natural model wording: %s',text=>{
  expect(renderConversation({parts:[part(text)]},evidence).reply).toBe(text);
 });
 it('accepts equivalent formatting without treating it as fabricated data',()=>{
  const facts=[{id:'F1',text:'PHP 2,400.00. Mobile 310.555.0118.'}];
  expect(renderConversation({parts:[part('PHP 2400. Call (310) 555-0118.','supported',['F1'])]},facts).reply).toContain('PHP 2400');
 });
 it('answers independent parts without appending generic fallbacks',()=>{
  const result=renderConversation({parts:[part('Mobile: 310.555.0118. Office: 310.555.0107.'),part('Hindi nakasaad ang owner.','uncertain',[])]},evidence);
  expect(result.reply).toBe('Mobile: 310.555.0118. Office: 310.555.0107.\n\nHindi nakasaad ang owner.');
  expect(result.links).toEqual([{label:'Contact',url:'https://example.org/contact'}]);
 });
 it.each([part('Hello','supported',[]),part('Wrong source','supported',['W99']),part('Write thief@example.net'),part('<script>alert(1)</script>')])('rejects malformed or mechanically unsupported replies',p=>{
  expect(()=>renderConversation({parts:[p]},evidence)).toThrow();
 });
 it('preserves an answer with raw, Markdown and HTML links and only supplies cited destinations',()=>{
  const galleries=[
   {id:'W1',text:'Beauty gallery. Daytime and bridal makeup samples.',url:'https://example.org/beauty',label:'Beauty'},
   {id:'W2',text:'Editorial gallery. Makeup samples for photoshoots.',url:'https://example.org/editorial',label:'Editorial'},
   {id:'W3',text:'Creative makeup.',url:'https://example.org/creative',label:'Creative'},
  ];
  const reply='Oo! Heto ang sample looks 💄\n\n- [Beauty gallery](https://example.org/beauty)\n- <a href="https://unreviewed.net/2026">Editorial gallery</a>\n- https://unreviewed.net/2027.';
  expect(renderConversation({parts:[part(reply,'supported',['W1','W2'])]},galleries)).toEqual({
   reply:'Oo! Heto ang sample looks 💄\n\n- Beauty gallery\n- Editorial gallery',
   links:[{label:'Beauty',url:'https://example.org/beauty'},{label:'Editorial',url:'https://example.org/editorial'}],
  });
 });
 it('recovers from a link-only reply without using a model-authored destination',()=>{
  expect(renderConversation({parts:[part('<https://unreviewed.net/2026>')]},evidence))
   .toEqual({reply:'You can open the reviewed pages below.',links:[{label:'Contact',url:'https://example.org/contact'}]});
  expect(renderConversation({parts:[part('https://unreviewed.net/2026','uncertain',[])]},evidence))
   .toEqual({reply:'I don’t have a reviewed link to share for that.',links:[]});
 });
 it('validates the remaining facts and preserves a reviewed email whose domain starts with www',()=>{
  const facts=[{id:'W1',text:'Email bookings@www.example.org. Returns within 14 days.'}];
  expect(renderConversation({parts:[part('Email bookings@www.example.org. (https://example.org/contact)')]},facts).reply)
   .toBe('Email bookings@www.example.org.');
  const result=renderConversation({parts:[part('Returns in 30 days. https://example.org/30')]},facts);
  expect(result.reply).toBe('I couldn’t verify that numerical detail from the reviewed information.');
  expect(result.reply).not.toContain('30');
 });
 it('distinguishes list numbers from factual amounts and keeps separately verified parts',()=>{
  const facts=[{id:'F1',text:'Basic Daytime Makeup starts at USD 150.',serviceName:'Basic Daytime Makeup'},
   {id:'F2',text:'Bridal Makeup starts at USD 350.',serviceName:'Bridal Makeup'},...evidence];
  const list='1. Basic Daytime Makeup — $150\n2) Bridal Makeup — $350';
  const options={question:'Anong services nyo at magkano?'};
  expect(renderConversation({parts:[part(list,'supported',['F1','F2'])]},facts,[],options).reply).toBe(list);
  const result=renderConversation({parts:[part('Basic Daytime Makeup — $999.','supported',['F1']),part('Returns in 14 days.') ]},facts,[],options);
  expect(result.reply).toContain('- Basic Daytime Makeup');
  expect(result.reply).toContain('Returns in 14 days.');
  expect(result.reply).toContain('makumpirma');
  expect(result.reply).not.toContain('999');
 });
 it('does not insert links into greetings or clarification',()=>{
  expect(renderConversation({parts:[part('Kumusta! Anong serbisyo ang kailangan mo?','conversation',[])]},evidence).links).toEqual([]);
 });
 it('keeps recently discussed product options under the context cap and removes literal emphasis markers',()=>{
  const url='https://example.org/products/court';
  const products=Array.from({length:20},(_,index)=>({
   name:index===19?'Court Shorts':`Other item ${index}`,category:'Clothing',description:'',
   url:index===19?url:`https://example.org/products/item-${index}`,
   details:{source:{url,checkedAt:'2026-11-06T00:00:00Z'},sizes:['S','M','L'],colors:['Black'],sizeChart:{measurements:'X'.repeat(2_000)}},
  }));
  const evidence=conversationEvidence([],[],[],products,{question:'Anong sizes nito?',history:[{role:'assistant',content:'Try the Court Shorts.'}]});
  expect(evidence[0]).toMatchObject({id:'P19',url,label:'Court Shorts'});
  expect(JSON.parse(evidence[0].text).listed_size_options).toEqual(['S','M','L']);
  expect(evidence.reduce((count,item)=>count+item.text.length,0)).toBeLessThan(18_000);
  expect(renderConversation({parts:[part('\\*\\*Court Shorts\\*\\* come in S, M, and L.','supported',['P19'])]},evidence))
   .toEqual({reply:`[Court Shorts](${url}) come in S, M, and L.`,links:[]});
 });
 it('retains the complete bounded corpus for multilingual questions',()=>{
  const pages=Array.from({length:7},(_,i)=>({url:`https://example.org/p${i}`,title:'Info',text:('Information for visitors. ').repeat(250)+` Special fact ${i}.`}));
  const knowledge=buildWebsiteKnowledge(pages,'https://example.org');
  const chosen=websitePassages(knowledge,'Ano ang kailangan bago pumunta?');
  expect(chosen.map(p=>p.text).join(' ')).toContain('Special fact 6');
  expect(chosen.reduce((n,p)=>n+p.text.length,0)).toBeLessThanOrEqual(48000);
 });
 it.each(cases)('passes source evidence for evaluation scenario $id',test=>{
  const pages=buildWebsiteKnowledge([{url:'https://example.org/',title:test.business,text:test.text}],'https://example.org');
  const context=conversationEvidence([],websitePassages(pages,test.question),[],test.products??[],{question:test.question,history:test.history??[]});
  // No assertion about what an uncalled model would answer.
  expect(context.length).toBeGreaterThan(0);
  expect(context.every(p=>p.id&&p.text)).toBe(true);
 });
 it('emits opt-in metadata without customer/source text',()=>{
  const log=vi.spyOn(console,'info').mockImplementation(()=>{});vi.stubEnv('HALODESK_AI_TRACE','true');
  try{expect(answerTrace('preview','test-model',evidence)).toMatch(/^[a-f0-9-]+$/);expect(log).toHaveBeenCalledOnce();expect(String(log.mock.calls[0][0])).not.toContain('hello@example.org');}finally{log.mockRestore();vi.unstubAllEnvs();}
 });
});
