import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import worker,{handle,classify} from './worker.mjs'
test('reject missing authentication before processing',async()=>{
  assert.equal((await worker.fetch(new Request('https://test',{method:'POST'}),{})).status,403)
})
test('single signals and non-English text alone are safe',()=>{
  for(const s of ['https://example.org','Привет','guaranteed returns']) assert.deepEqual(classify(s),[])
})
test('routing, permission probe, pause and revocation',async()=>{
  const sqlite=new DatabaseSync(':memory:')
  sqlite.exec(readFileSync('schema.sql','utf8'))
  const db={prepare:q=>({bind:(...v)=>({first:()=>sqlite.prepare(q).get(...v),run:()=>sqlite.prepare(q).run(...v)})})}
  const sent=[]
  const conn={id:'A',user:{id:1},is_enabled:true}
  const run=u=>handle(u,db,async(method,data)=>{
    if(method==='getBusinessConnection')return conn
    assert.equal(method,'sendMessage')
    sent.push(data)
  })
  const cmd=(id,text)=>run({message:{chat:{type:'private',id},from:{id},text}})
  const dm=(id,key='A')=>run({business_message:{chat:{type:'private',id},from:{id},business_connection_id:key,message_id:9,text:'Free bitcoin https://example.org'}})
  await cmd(1,'/start')
  await run({business_connection:conn})
  await cmd(1,'/status')
  assert.match(sent.at(-1).text,/unavailable/)
  await cmd(2,'/start')
  await cmd(2,'/pause')
  sent.length=0
  await dm(1)
  await dm(3,'B')
  await dm(3)
  assert.deepEqual(sent.map(x=>x.chat_id),[1])
  assert.ok(!sent[0].text.includes('example.org'))
  await cmd(1,'/pause')
  await dm(3)
  assert.equal(sent.length,2)
  await cmd(1,'/monitor')
  await run({business_connection:{...conn,is_enabled:false}})
  await dm(3)
  assert.equal(sent.length,3)
  assert.equal(sqlite.prepare('SELECT count(*) n FROM accounts').get().n,1)
})
