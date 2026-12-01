import {createAirMailBoard} from './arcade-board.js?v=2';
import {drawMailPlane, drawCourier} from './air-mail-art.js?v=5';

// Fit the view to whole device pixels. The browser UI remains independently responsive.
export function fitMailPixels(cssWidth, dpr = 1) {
  const deviceWidth = Math.max(1, Math.floor(cssWidth * dpr + 1e-7));
  const preferredView = cssWidth < 530 ? 320 : 560;
  const zoom = Math.max(1, Math.round(deviceWidth / preferredView));
  const width = Math.floor(deviceWidth / zoom);
  return {width, zoom, cssWidth:width * zoom / dpr, cssHeight:216 * zoom / dpr};
}

const dispatchHints = {
  'Stamp trail':'Follow the mail trail →',
  'Clean flight':'Avoid crates. A hit restarts the clean stretch.',
  'Airdrop catch':'Watch for the pilot’s blue parcel.',
  'Stamp sprint':'Try the moving decks to reach more stamps.'
};
const missions = [
  {key:'stamp', title:'Stamp trail', target:5},
  {key:'clean', title:'Clean flight', target:35, unit:' m'},
  {key:'air', title:'Airdrop catch', target:1},
  {key:'stamp', title:'Stamp sprint', target:8}
];

// Side missions are independent of the leaderboard and never reset the run.
export function createMailDispatch() {
  let completed = 0, progress = 0, startMetres = 0, distance = 0;
  return {
    update({metres, stamps = 0, drops = 0, hit = false}) {
      distance = metres;
      const mission = missions[completed % missions.length];
      if (mission.key === 'clean') {
        if (hit) startMetres = distance;
        progress = Math.max(0, distance - startMetres);
      } else {
        progress += mission.key === 'air' ? drops : stamps;
      }
      if (progress < mission.target) return null;
      completed++;
      progress = 0;
      startMetres = distance;
      return mission.title;
    },
    read() {
      const {title, target, unit = ''} = missions[completed % missions.length];
      return {title, target, unit, progress, completed};
    }
  };
}


export async function mountAirMail(host) {
  const root = host.attachShadow({mode: 'open'});
  const sheet = document.createElement('link');
  sheet.rel = 'stylesheet';
  sheet.href = new URL('./arcade.css?v=6', import.meta.url).href;
  const styled = new Promise((resolve, reject) => {
    sheet.onload = resolve;
    sheet.onerror = () => reject(new Error('Game stylesheet unavailable'));
  });
  root.append(sheet);
  await styled;
  const surface = document.createElement('div');
  surface.className = 'game-surface';
  surface.innerHTML = `<section class="cabinet" aria-label="Air Mail arcade game">
<div class="flight-banner">
  <div><span class="flight-kicker">AIR MAIL SERVICE</span><strong id="flight-route">Bay Airfield</strong></div>
  <span id="flight-phase">PRE-FLIGHT</span>
</div>
<div class="instruments"><span>DISTANCE <b id="distance">0 m</b></span><span>SCORE <b id="score">0</b></span><span>STAMPS <b id="stamps">0</b></span><span>LIVES <b id="lives">♥♥♥</b></span></div>
<div class="dispatch" aria-label="Optional dispatch challenge"><span>DISPATCH</span><strong id="dispatch-title"></strong><span id="dispatch-progress"></span><span id="dispatch-cleared" aria-label="Dispatches completed"></span></div>
<div class="airfield"><canvas width="640" height="216" tabindex="0" aria-label="Airfield. Enter starts or resumes. Run automatically. Use left to slow down, right to speed up, and Space or Up to jump.">Air Mail requires canvas support.</canvas></div>
<div class="bar"><div role="status" id="status">You run automatically. Jump through the first trail of stamps.</div><button type="button" id="finish" hidden>End run</button><button type="button" id="action">Start game</button></div>
</section>
<div class="inputs" role="group" aria-label="Game controls">
  <div class="throttle" role="group" aria-label="Speed control">
    <button type="button" data-control="left" aria-label="Slow down"><span aria-hidden="true">‹</span> Slow</button>
    <button type="button" data-control="right" aria-label="Speed up">Fast <span aria-hidden="true">›</span></button>
  </div>
  <button type="button" class="jump-key" data-control="jump" aria-label="Jump ↑"><span aria-hidden="true">↑</span> Jump</button>
</div>
<p class="keys">← slow · → fast <i>·</i> Space jump / double jump <i>·</i> Esc pause</p>
<section class="records" aria-labelledby="records-title">
<div class="records-head"><h2 id="records-title">Leaderboard</h2><div class="tabs"><button id="device" aria-pressed="true">This device</button><button id="world" aria-pressed="false">World</button></div></div>
<form id="post-score" hidden><label>Initials <input id="initials" required maxlength="3" pattern="[A-Za-z]{1,3}" placeholder="ABC" autocomplete="off"></label><button>Post score</button></form>
<p id="board-status" role="status"></p><ol id="rankings"></ol>
</section>`;
  root.append(surface);
  const board = createAirMailBoard(root);
  const canvas = root.querySelector('canvas');
  const airfield = root.querySelector('.airfield');
  const routeLabel = root.querySelector('#flight-route');
  const phaseLabel = root.querySelector('#flight-phase');
  const g = canvas.getContext('2d');
  const action = root.querySelector('#action');
  const status = root.querySelector('#status');
  const dispatchUI = Object.fromEntries(['title','progress','cleared'].map(key => [key, root.querySelector('#dispatch-'+key)]));
  let dispatch, dispatchLine, dispatchUntil;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const tileWidth = 640, floor = 190, blockWidth = 336;
  const routes = [
    {name:'Bay Airfield', sky:['#92cbd5','#ffe1b1'], hills:['#a4b9a8','#79a195']},
    {name:'Island Pier', sky:['#72c9cc','#ffe4ae'], hills:['#9bd2b3','#70a998']},
    {name:'Night Express', sky:['#32325d','#bd87a8'], hills:['#79729c','#595e87']},
    {name:'Alpine Post', sky:['#a2bfdf','#edf0e2'], hills:['#a9bed3','#7e9bb4']}
  ];
  let decks, crates, stamps, drops, nextBlock, points, hearts, distance, hurt, delivery;
  const inks = ['#fbda83','#f9ba99','#f5e8b8'];
  let mode = 'ready', player, count, camera, clock = 0, previous = null;
  const held = new Map();
  let airJump = true, jumpBuffer = 0, grace = 0, sparks = [];

  function extendCourse() {
    while (nextBlock*blockWidth < camera+canvas.width+blockWidth) {
      const n=nextBlock++, base=n*blockWidth;
      // Ease players in, then rotate the order of the four encounters.
      const kind=(n+Math.floor(n/4))%4;
      const offset=Math.round(14*Math.sin(n*2.4));
      const at=(x,y)=>stamps.push({x:base+x,y});
      if (kind===0) {
        const x=base+184+offset, h=20+(n%3)*3;
        crates.push({x,w:25,h});
        for (const [dx,dy] of [[-56,25],[-32,47],[0,57],[32,47],[56,25]]) at(184+offset+dx,floor-dy);
      } else if(kind===1 || kind===3) {
        for(let i=0;i<3;i++) {
          const moving=kind===1 && i===1;
          const x=base+42+i*100+offset, y=[164,137,154][i];
          decks.push({x,base:x,y,w:66,moving});
          stamps.push({x:x+33,y:y-14,deck:decks[decks.length-1]});
        }
        if(kind===3) crates.push({x:base+182,w:26,h:23});
      } else {
        drops.push(base+190+offset);
        at(62,floor-12); at(99,floor-24); at(137,floor-39);
      }
    }
    decks=decks.filter(d=>d.x+d.w>camera-50);
    crates=crates.filter(c=>c.x+c.w>camera-50);
    stamps=stamps.filter(s=>!s.collected && s.x>camera-50);
  }
  function reset() {
    player={x:39,y:floor,vy:0};
    count=points=distance=camera=nextBlock=clock=jumpBuffer=hurt=0;
    hearts=3; grace=.1; airJump=true; delivery=null;
    decks=[]; crates=[]; stamps=[]; drops=[]; sparks=[]; held.clear();
    dispatch=createMailDispatch(); dispatchLine=''; dispatchUntil=0;
    routeLabel.textContent=routes[0].name;
    extendCourse(); updateHud(); updateDispatch();
  }
  function updateHud() {
    root.querySelector('#distance').textContent=distance+' m';
    root.querySelector('#score').textContent=points;
    root.querySelector('#stamps').textContent=count;
    root.querySelector('#lives').textContent='♥'.repeat(hearts)+'♡'.repeat(3-hearts);
  }
  function updateDispatch() {
    const {title, target, unit, progress, completed} = dispatch.read();
    const values = {title, progress:progress+'/'+target+unit, cleared:completed+' ✓'};
    for (const [key, value] of Object.entries(values)) {
      if (dispatchUI[key].textContent !== value) dispatchUI[key].textContent = value;
    }
  }
  function endRun() {
    if (mode!=='playing' && mode!=='paused') return;
    setMode('over');
    status.textContent = 'Final score: '+points+' · '+distance+' m · '+dispatch.read().completed+' dispatches';
    board.finish(points,distance);
  }
  root.querySelector('#finish').onclick=endRun;
  function setMode(next, focusControl = true) {
    mode = next; held.clear(); jumpBuffer = 0;
    phaseLabel.textContent = {playing:'IN FLIGHT',paused:'ON HOLD',over:'LANDED'}[next];
    // The first frame after start/resume only redraws. Paused or idle time is not gameplay.
    if (next === 'playing') previous = null;
    action.textContent = {playing:'Pause',paused:'Resume',over:'Fly again'}[next];
    status.textContent = {playing:'Follow the mail trail →',paused:'Paused.',over:'Run complete.'}[next];
    root.querySelector('#finish').hidden = next!=='paused';
    if (!focusControl) return;
    if (next === 'playing') requestDraw();
    if (next === 'playing') canvas.focus({preventScroll:true});
    else action.focus({preventScroll:true});
  }
  action.onclick = () => {
    if (mode === 'playing') setMode('paused');
    else { if (mode !== 'paused') { reset(); board.start(); } setMode('playing'); }
  };
  function press(id,control) {
    if (mode !== 'playing' || held.has(id)) return;
    held.set(id,control);
    if (control === 'jump') jumpBuffer = .12;
  }
  const keys = {ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'jump',Space:'jump',KeyW:'jump'};
  canvas.onkeydown = e => {
    if (e.code === 'Enter' && mode !== 'playing') {
      e.preventDefault();
      if (!e.repeat) action.click();
      return;
    }
    if (keys[e.code]) { e.preventDefault(); if (!e.repeat) press(e.code,keys[e.code]); }
    if (e.code === 'Escape' && mode === 'playing') setMode('paused');
  };
  window.addEventListener('keyup', e => held.delete(e.code));
  root.querySelectorAll('[data-control]').forEach(button => {
    button.onpointerdown = e => {
      e.preventDefault(); button.setPointerCapture(e.pointerId); press(e.pointerId,button.dataset.control);
    };
    button.onlostpointercapture = e => held.delete(e.pointerId);
  });
  function pause() {
    if (mode === 'playing') setMode('paused', false);
  }
  window.addEventListener('blur', pause);
  host.addEventListener('focusout', event => {
    if (event.relatedTarget && !root.contains(event.relatedTarget) && event.relatedTarget !== host) pause();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  function planeX() {
    if(mode==='ready') return ((clock*32+canvas.width*.71+75)%(canvas.width+160))-75;
    return delivery ? delivery.target+(clock-delivery.release)*200 : camera-100;
  }
  function planeY() { return 37 + 3*Math.sin(clock*2); }
  function step(dt) {
    const buttons=[...held.values()];
    const pace=125+Math.min(30,distance/60);
    const speed=pace+35*(Number(buttons.includes('right'))-Number(buttons.includes('left')));
    player.x+=speed*dt;
    camera=Math.max(0,player.x-canvas.width*.30);
    const metres=Math.floor((player.x-39)/5);
    points+=10*(Math.floor(metres/10)-Math.floor(distance/10));
    distance=metres;
    extendCourse();
    if (jumpBuffer>0 && (grace>0 || airJump)) {
      if(grace<=0) airJump=false;
      player.vy=-237; grace=0; jumpBuffer=0;
    }
    jumpBuffer-=dt; grace-=dt; hurt=Math.max(0,hurt-dt);
    const old=player.y;
    player.vy+=520*dt; player.y+=player.vy*dt;
    let landing=floor;
    for(const deck of decks) {
      if(deck.moving) deck.x=deck.base+18*Math.sin(clock*1.6);
      if(player.x>=deck.x-3 && player.x<=deck.x+deck.w+3 && old<=deck.y+.01) landing=Math.min(landing,deck.y);
    }
    if(player.vy>=0 && player.y>=landing) {
      player.y=landing; player.vy=0; grace=.09; airJump=true;
    }
    let hit=false, picked=0, airdrops=0;
    for(const crate of crates) {
      if(!crate.hit && !hurt && player.x+4>crate.x && player.x-4<crate.x+crate.w && player.y>floor-crate.h+2) {
        crate.hit=true; hearts--; hurt=1; hit=true;
        if(hearts===0) { updateHud(); endRun(); return; }
      }
    }
    if(drops.length && drops[0]-player.x<340) {
      delivery={target:drops.shift(),release:clock+.9,dropped:false};
    }
    if(delivery && !delivery.dropped && clock>=delivery.release) {
      stamps.push({x:delivery.target,y:planeY()+7,air:true,landing:floor-10});
      delivery.dropped=true;
    }
    for(const s of stamps) {
      if(s.deck) s.x=s.deck.x+s.deck.w/2;
      if(s.air) s.y=Math.min(s.landing,s.y+53*dt);
      if(Math.abs(player.x-s.x)<12 && Math.abs(player.y-10-s.y)<16) {
        s.collected=true; count++; picked++; if(s.air) airdrops++; points+=s.air?200:100;
        for(let i=0;i<6;i++) sparks.push({x:s.x,y:s.y,dx:Math.cos(i)*30,dy:-30+Math.sin(i)*20,life:.4});
      }
    }
    const cleared = dispatch.update({metres:distance, stamps:picked, drops:airdrops, hit});
    if (cleared) {
      dispatchLine = cleared+' complete ✓';
      dispatchUntil = clock+2.2;
      if (!reduced.matches) {
        for (let i=0; i<12; i++) sparks.push({x:player.x,y:player.y-14,dx:Math.cos(i)*54,dy:-48+Math.sin(i)*32,life:.55});
      }
    }
    const message = clock < dispatchUntil ? dispatchLine : dispatchHints[dispatch.read().title];
    if (status.textContent !== message) status.textContent = message;
    const nextRoute = routes[Math.floor(camera/(tileWidth*3))%routes.length].name;
    if (routeLabel.textContent !== nextRoute) routeLabel.textContent = nextRoute;
    updateDispatch();
    for(const p of sparks) { p.x+=p.dx*dt; p.y+=p.dy*dt; p.life-=dt; }
    sparks=sparks.filter(p=>p.life>0); updateHud();
  }
  function rect(x,y,w,h,c) { g.fillStyle=c; g.fillRect(Math.round(x),Math.round(y),w,h); }
  function poly(points,color) {
    g.fillStyle=color; g.beginPath(); points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y)); g.closePath(); g.fill();
  }
  function scene() {
    const w=canvas.width, t=clock;
    const scenery=camera/(tileWidth*3);
    const variant=Math.floor(scenery)%routes.length, route=routes[variant];
    const next=routes[(variant+1)%routes.length];
    const blend=Math.max(0,(scenery%1-.78)/.22);
    function tint(a,b) {
      const channels=[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-blend)+parseInt(b.slice(i,i+2),16)*blend));
      return 'rgb('+channels.join(',')+')';
    }
    const sky=g.createLinearGradient(0,0,0,150);
    sky.addColorStop(0,tint(route.sky[0],next.sky[0])); sky.addColorStop(1,tint(route.sky[1],next.sky[1])); rect(0,0,w,216,sky);
    for(let i=0;i<6;i++) {
      const x=((i*139+52-camera*.15)%840+840)%840-48, y=24+(i%3)*17;
      rect(x,y,45,4,'#fff1d1');rect(x+7,y-4,29,5,'#fff1d1');rect(x+13,y-7,13,4,'#fff1d1');
    }
    for(let layer=0;layer<2;layer++){
      const points=[[0,170]];
      for(let x=0;x<=w+4;x+=4){
        const d=x+camera*(.19+layer*.17);
        points.push([x,128+layer*14-18*Math.sin(d/65+layer*2)-9*Math.sin(d/27)]);
      }
      points.push([w,170]);poly(points,tint(route.hills[layer],next.hills[layer]));
    }
    g.save();g.translate(-Math.round(camera),0);
    for(let tile=Math.floor(camera/tileWidth);tile<=Math.floor((camera+w)/tileWidth);tile++) {
    g.save(); g.translate(tile*tileWidth,0);
    const variant=Math.floor(tile/3)%routes.length;
    if (variant===0) {
    // Control tower, glazed terminal and painted runway.
    rect(480,114,11,52,'#d8c5a6');rect(477,107,17,10,'#658389');rect(475,104,21,3,'#f2e1bc');rect(485,96,1,8,'#505c61');
    rect(18,148,158,19,'#d1c8ae');rect(15,145,165,4,'#f8dfb3');
    for(let x=22;x<171;x+=12) rect(x,152,9,6,'#76949a');
    } else if (variant===1) {
      rect(0,146,tileWidth,21,'#60b4b6');
      for(let x=12;x<tileWidth;x+=45) rect(x+Math.round(Math.sin(t+x)*3),152+x%7,12,1,'#b5e2d2');
      for(const x of [70,441,559]) {
        rect(x,127,4,40,'#96755c');
        for(const dx of [-22,22]) poly([[x+2,124],[x+dx,133],[x+dx,139],[x+2,129]],'#447e6d');
      }
    } else if (variant===2) {
      for(let i=0;i<32;i++) rect((i*83)%tileWidth,10+(i*13)%65,2,1,'#ffe7ad');
      for(let x=9;x<tileWidth;x+=22){
        const h=18+(x*13)%34;
        rect(x,167-h,19,h,'#505877');
        for(let dy=5;dy<h;dy+=8) rect(x+4,167-h+dy,9,2,'#e8ba86');
      }
    } else {
      for(const x of [60,220,411,545]) {
        poly([[x-70,150],[x,74],[x+67,150]],'#8b9faf');
        poly([[x-22,98],[x,74],[x+23,100],[x+6,92],[x-3,98],[x-10,91]],'#f4f3dd');
      }
    }
    rect(0,167,tileWidth,23,['#a8b393','#d4be94','#686887','#d4dfda'][variant]);rect(0,floor,tileWidth,26,'#445963');rect(0,floor,tileWidth,3,'#eed2a4');
    for(let x=0;x<tileWidth;x+=32) rect(x,205,13,2,'#adb4a8');
    g.restore();
    }
    for (const crate of crates) {
      rect(crate.x,floor-crate.h,crate.w,crate.h,'#823f32');
      rect(crate.x+2,floor-crate.h+2,crate.w-4,crate.h-4,'#ce6748');
      for(let i=0;i<crate.w-6;i+=8) poly([[crate.x+i+1,floor-crate.h+7],[crate.x+i+6,floor-crate.h+2],[crate.x+i+9,floor-crate.h+2],[crate.x+i+4,floor-crate.h+7]],'#ffd573');
    }
    for(const {x,y,w:width,moving,base} of decks) {
      if(moving) {
        rect(base-18,y+10,width+36,2,'#657d81');
        rect(x+8,y+8,4,4,'#475763'); rect(x+width-12,y+8,4,4,'#475763');
      } else {
        rect(x+5,y+6,3,floor-y-6,'#798580');rect(x+width-9,y+6,3,floor-y-6,'#798580');
      }
      rect(x,y,width,3,'#ffe5a2');rect(x,y+3,width,5,'#975d4a');
      for(let dx=2;dx<width-4;dx+=11) rect(x+dx,y+3,5,3,'#cf8c62');
    }
    for(const s of stamps.filter(s=>!s.collected)){
      const y=Math.round(s.y+Math.sin(t*3+s.x)*1.5);
      if(s.air && s.y<s.landing-1){
        poly([[s.x-11,y-12],[s.x-7,y-17],[s.x+6,y-17],[s.x+11,y-12]],'#e47557');
        poly([[s.x-10,y-12],[s.x-8,y-12],[s.x,y-4]],'#796b60');
        poly([[s.x+10,y-12],[s.x+8,y-12],[s.x,y-4]],'#796b60');
      }
      rect(s.x-5,y-6,10,12,'#914e3c');rect(s.x-6,y-4,12,8,'#ffe7aa');rect(s.x-4,y-6,8,12,'#ffe7aa');
      rect(s.x-3,y-3,6,6,s.air?'#57979b':'#df7c51');rect(s.x-1,y-2,2,3,'#fff1c7');
    }
    g.save();g.translate(Math.round(player.x),Math.round(player.y));if(hurt>0) g.globalAlpha=.55;
    const stride=mode==='playing'&&player.vy===0?Math.round(Math.sin(t*19)):0;
    drawCourier(g,stride,player.vy!==0);
    g.restore();
    drawMailPlane(g, planeX(), planeY(), clock);
    sparks.forEach((p,i)=>rect(p.x,p.y,2,2,inks[i%3]));g.restore();
  }
  let onScreen = true, frameId = 0, geometry, geometryDirty = true;
  function resizeField() {
    const dpr = window.devicePixelRatio || 1;
    if (!geometryDirty && geometry?.dpr === dpr) return;
    const frameWidth = airfield.getBoundingClientRect().width;
    if (!frameWidth) return;
    const view = fitMailPixels(frameWidth,dpr);
    if (canvas.width !== view.width) canvas.width = view.width;
    canvas.style.width = view.cssWidth+'px';
    canvas.style.height = view.cssHeight+'px';
    g.imageSmoothingEnabled = false;
    geometry = {dpr}; geometryDirty = false;
    camera=Math.max(0,player.x-canvas.width*.30);
    extendCourse();
  }
  function requestDraw() {
    if (onScreen && !frameId) frameId = requestAnimationFrame(frame);
  }
  function frame(now) {
    frameId = 0;
    if (!onScreen || !host.getClientRects().length) return;
    const dt = previous === null ? 0 : Math.min((now - previous) / 1000, .05);
    previous = now;
    resizeField();
    if (mode === 'playing' && dt > 0) { clock += dt; step(dt); }
    else if (mode === 'ready' && !reduced.matches) clock += dt;
    scene();
    if (mode === 'playing' || (mode === 'ready' && !reduced.matches)) requestDraw();
  }
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) requestDraw();
    else pause();
  }).observe(canvas);
  const layoutChanged = () => { geometryDirty = true; requestDraw(); };
  new ResizeObserver(layoutChanged).observe(airfield);
  window.addEventListener('resize',layoutChanged,{passive:true});
  reduced.addEventListener('change', requestDraw);
  reset(); requestDraw();
  return {
    pause,
    open() {
      action.focus({preventScroll:true});
      geometryDirty = true;
      requestDraw();
    }
  };
}

const standalone = globalThis.document?.querySelector('[data-standalone-air-mail]');
if (standalone) mountAirMail(standalone).catch(() => {
  standalone.textContent = 'Air Mail could not load. Reload to try again.';
});
