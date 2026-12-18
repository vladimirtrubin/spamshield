export function classify(input) {
  const s = input.normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g,'').toLowerCase()
  const reasons = []
  if (/\b(?:send|share|enter|verify|confirm|provide)\b.{0,24}\b(?:seed phrase|recovery phrase|login code|one.time password)\b/.test(s)) reasons.push('credential request')
  if (/\b(?:guaranteed returns?|double your (?:money|bitcoin|crypto)|free bitcoin|crypto giveaway)\b/.test(s)) reasons.push('financial promise')
  if (/(?:https?:\/\/|t\.me\/|bit\.ly\/|www\.)/.test(s)) reasons.push('link')
  return reasons.length >= 2 ? reasons : []
}

export async function handle(u, db, api) {
  const sql = (q,...args) => db.prepare(q).bind(...args)
  const tell = (id,text) => api('sendMessage',{chat_id:id,text})
  const m = u.message
  if (m?.chat?.type === 'private' && m.from?.id === m.chat.id && !m.business_connection_id) {
    const id = m.chat.id
    const cmd = m.text?.split(' ')[0]
    if (cmd === '/forget') {
      await sql('DELETE FROM accounts WHERE owner=?',id).run()
      return tell(id,'Local settings removed. Disconnect in Telegram Chat Automation to stop delivery.')
    }
    if (cmd === '/start') {
      await sql('INSERT OR IGNORE INTO accounts(owner) VALUES(?)',id).run()
      return tell(id,'SpamShield checks English scam patterns in selected DMs. Message contents are processed temporarily. We store account ID, connection ID and mode. Alerts go to you. Connect in Settings → Chat Automation and exclude contacts. Then /status. /pause stops checks, /monitor resumes, /forget removes settings.')
    }
    const a = await sql('SELECT * FROM accounts WHERE owner=?',id).first()
    if (!a) return tell(id,'Use /start first.')
    if (['/pause','/monitor'].includes(cmd)) {
      await sql('UPDATE accounts SET mode=? WHERE owner=?',cmd.slice(1),id).run()
      return tell(id,'Mode set to '+cmd.slice(1))
    }
    if (!a.connection) return tell(id,'Connect or reconnect after /start in Settings → Chat Automation.')
    const c = await api('getBusinessConnection',{business_connection_id:a.connection})
    if (c.user.id !== id || !c.is_enabled) return tell(id,'Reconnect in Chat Automation.')
    return tell(id,'Mode: '+a.mode+'. Delete permission: '+(c.rights?.can_delete_all_messages?'granted':'unavailable')+'. This pilot only sends warnings.')
  }
  const c = u.business_connection
  if (c) {
    if (!c.is_enabled) return sql('DELETE FROM accounts WHERE connection=? AND owner=?',c.id,c.user.id).run()
    const live = await api('getBusinessConnection',{business_connection_id:c.id})
    if (live.is_enabled && live.user.id === c.user.id)
      await sql('UPDATE accounts SET connection=? WHERE owner=?',c.id,c.user.id).run()
    return
  }
  const b = u.business_message
  if (!b?.business_connection_id || b.chat.type !== 'private' || b.from?.id !== b.chat.id || b.from.is_bot || b.sender_business_bot) return
  const a = await sql("SELECT owner FROM accounts WHERE connection=? AND mode='monitor'",b.business_connection_id).first()
  if (!a || a.owner === b.from.id) return
  const reasons = classify(b.text || b.caption || '')
  if (reasons.length) await tell(a.owner,'Possible scam in private chat '+b.chat.id+' (message '+b.message_id+'): '+reasons.join(', ')+'. Check before responding. Nothing was removed.')
}

export default {
  async fetch(req,env) {
    if (req.method !== 'POST' || !env.WEBHOOK_SECRET || req.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.WEBHOOK_SECRET) return new Response(null,{status:403})
    try {
      await handle(await req.json(),env.DB,async (method,data)=>{
        const r = await fetch('https://api.telegram.org/bot'+env.BOT_TOKEN+'/'+method,{
          method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)
        })
        const result = await r.json()
        if (!result.ok) throw Error('API failure')
        return result.result
      })
      return new Response('OK')
    } catch { return new Response(null,{status:503}) }
  }
}
