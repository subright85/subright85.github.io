const AirMailBoard = (() => {
  const key = 'air-mail-distance-v1';
  const base = 'https://air-mail-scores.subright.workers.dev';
  const online = location.hostname === 'subright85.github.io';
  const list = document.querySelector('#rankings');
  const message = document.querySelector('#board-status');
  const form = document.querySelector('#post-score');
  const input = document.querySelector('#initials');
  let device = [];
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(saved)) device = saved.filter(r=>Number.isSafeInteger(r.score) && Number.isSafeInteger(r.distance)).slice(0,10);
  } catch { /* Browser storage may be unavailable. */ }
  let tab = 'device', request = 0, ticket, result, generation = 0;
  function show(rows, empty) {
    list.replaceChildren();
    rows.forEach((row,index) => {
      const item=document.createElement('li');
      for(const label of [String(index+1).padStart(2,'0')+'  '+row.name,row.distance+' m',row.score.toLocaleString()+' pts']) {
        const cell=document.createElement('span'); cell.textContent=label; item.append(cell);
      }
      list.append(item);
    });
    message.textContent=rows.length?'':empty;
  }
  async function api(path, body) {
    const options=body ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {};
    const response=await fetch(base+path,{...options,cache:'no-store',signal:AbortSignal.timeout(8000)});
    if (!response.ok) throw Error('Score service unavailable');
    return response.json();
  }
  async function select(next) {
    tab=next; const serial=++request;
    for(const name of ['device','world']) document.getElementById(name).setAttribute('aria-pressed',String(name===tab));
    if(tab==='device') { show(device,'Finish a run to set the first score.'); return; }
    list.replaceChildren();
    if(!online) { message.textContent='World scores are available on the live arcade.'; return; }
    message.textContent='Loading world scores…';
    try {
      const rows=await api('/scores');
      if(serial===request) show(rows,'Be the first pilot on the board.');
    } catch { if(serial===request) message.textContent='World leaderboard is offline. Your device records are still available.'; }
  }
  for(const name of ['device','world']) document.getElementById(name).onclick=()=>select(name);
  form.onsubmit=async e=>{
    e.preventDefault();
    const run=result, name=input.value.trim().toUpperCase();
    if(!run || run.pending || !/^[A-Z]{1,3}$/.test(name)) return;
    run.pending=true; form.querySelector('button').disabled=true;
    try {
      await api('/scores',{ticket:run.ticket,name,score:run.score,distance:run.distance});
      if(result===run) { form.hidden=true; result=null; await select('world'); }
    } catch { if(result===run) message.textContent='Could not post this score. Try again.'; }
    finally { run.pending=false; form.querySelector('button').disabled=false; }
  };
  select('device');
  return {
    start() {
      generation++; result=null; form.hidden=true;
      ticket=online ? api('/runs',{}).catch(()=>null) : Promise.resolve(null);
    },
    async finish(score,distance) {
      if(score===0) return;
      device.push({name:'YOU',score,distance});
      device.sort((a,b)=>b.score-a.score || b.distance-a.distance);
      device=device.slice(0,10);
      try { localStorage.setItem(key,JSON.stringify(device)); } catch { /* Keep in memory. */ }
      select('device');
      const id=generation, session=await ticket;
      if(id!==generation) return;
      if(session?.ticket) { result={score,distance,ticket:session.ticket}; form.hidden=false; }
      else if(online) message.textContent='World scoring was offline for this run.';
    }
  };
})();
