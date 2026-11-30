const origin = 'https://subright85.github.io';
const headers = {'Access-Control-Allow-Origin':origin,'Cache-Control':'no-store'};
function json(body,status=200) { return Response.json(body,{status,headers}); }

export default {
  async fetch(request,env) {
    const path = new URL(request.url).pathname;
    if(path!=='/scores' && path!=='/runs') return json({},404);
    if(request.method==='OPTIONS') return new Response(null,{headers:{...headers,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'}});
    if(request.method==='POST' && request.headers.get('Origin')!==origin) return json({},403);
    if(!(request.method==='POST' || (request.method==='GET' && path==='/scores'))) return json({},405);
    return env.BOARD.get(env.BOARD.idFromName('air-mail-continuous')).fetch(request);
  }
};

export class Scoreboard {
  constructor(state) {
    this.store=state.storage;
    state.blockConcurrencyWhile(async()=>{
      let bytes=await this.store.get('key');
      if(!bytes) { bytes=crypto.getRandomValues(new Uint8Array(32)); await this.store.put('key',bytes); }
      this.key=await crypto.subtle.importKey('raw',bytes,{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
    });
  }
  async fetch(request) {
    if(request.method==='GET') {
      const rows=await this.store.get('top') || [];
      return json(rows.map(({name,score,distance})=>({name,score,distance})));
    }
    const enc = new TextEncoder();
    if(new URL(request.url).pathname==='/runs') {
      const id=Date.now()+'.'+crypto.randomUUID();
      const bytes=await crypto.subtle.sign('HMAC',this.key,enc.encode(id));
      return json({ticket:id+'.'+btoa(String.fromCharCode(...new Uint8Array(bytes)))});
    }
    if(Number(request.headers.get('Content-Length'))>1024) return json({},413);
    // Consume at most a small JSON record even when no length header was sent.
    const reader=request.body?.getReader();
    if(!reader) return json({},400);
    const decoder=new TextDecoder(); let text='',size=0;
    while(true) {
      const {value,done}=await reader.read();
      if(done) break;
      size+=value.length;
      if(size>1024) { await reader.cancel(); return json({},413); }
      text+=decoder.decode(value,{stream:true});
    }
    let data;
    try { data=JSON.parse(text+decoder.decode()); } catch { return json({},400); }
    const {name,score,distance,ticket}=data || {};
    if(typeof name!=='string' || !/^[A-Z]{1,3}$/.test(name) || !Number.isSafeInteger(distance) || distance<0 ||
       !Number.isSafeInteger(score) || score<=0 || (score-10*Math.floor(distance/10))%100!==0 || score<10*Math.floor(distance/10) ||
       score>10*Math.floor(distance/10)+(Math.floor((distance*5+60)/336)+1)*700 || typeof ticket!=='string') return json({},400);
    const parts=ticket.split('.');
    if(parts.length!==3 || !/^\d{13}$/.test(parts[0]) || !/^[a-f\d-]{36}$/.test(parts[1]) || !/^[A-Za-z0-9+/]{43}=$/.test(parts[2])) return json({},400);
    const id=parts.slice(0,2).join('.');
    const age=Date.now()-Number(parts[0]);
    if(age+3000<distance*5/190*1000 || age>86400000 || !await crypto.subtle.verify('HMAC',this.key,Uint8Array.from(atob(parts[2]),c=>c.charCodeAt(0)),enc.encode(id))) return json({},403);
    await this.store.transaction(async txn=>{
      const rows=await txn.get('top') || [];
      if(rows.some(row=>row.id===id)) return;
      rows.push({id,name,score,distance});
      rows.sort((a,b)=>b.score-a.score || b.distance-a.distance);
      await txn.put('top',rows.slice(0,10));
    });
    return json({ok:true});
  }
}
