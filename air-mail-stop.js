import {drawMailPlane} from './air-mail-art.js?v=5';

function illustrate(stamp, time = 0) {
  const g = stamp.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 55);
  sky.addColorStop(0, '#9fc9ce');
  sky.addColorStop(1, '#f9dfb8');
  g.fillStyle = sky;
  g.fillRect(0, 0, 108, 62);
  g.fillStyle = '#fff1bd';
  g.beginPath(); g.arc(81, 19, 10, 0, 2 * Math.PI); g.fill();
  g.fillStyle = '#fff1d7';
  g.fillRect(4, 15, 23, 2); g.fillRect(9, 12, 10, 3);
  for (const [base, color, phase] of [[45, '#9bad9a', 0], [55, '#638d86', 2]]) {
    g.fillStyle = color;
    g.beginPath(); g.moveTo(0, 62);
    for (let x = 0; x <= 108; x += 2) {
      g.lineTo(x, Math.round(base - 5 * Math.sin(x / 12 + phase) - 7 * Math.cos(x / 23)));
    }
    g.lineTo(108, 62); g.fill();
  }
  drawMailPlane(g, 50 + 4 * Math.sin(time * 2), 28 - 2 * Math.sin(time * 3), time + .3, false);
}

function installStamp(stop) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'mail-ticket';
  button.setAttribute('aria-controls', 'mail-game');
  button.setAttribute('aria-expanded', 'false');
  function setLabel(label) {
    button.setAttribute('aria-label', label);
    button.title = label;
  }
  setLabel('Play Air Mail');
  button.innerHTML = '<canvas width="108" height="62" aria-hidden="true"></canvas>';
  stop.closest('.globe-panel').querySelector('.globe-controls').append(button);
  stop.innerHTML = `<div class="mail-drawer" id="mail-game" hidden>
    <div class="mail-game-host"></div><p class="mail-loading" role="status"></p>
  </div>`;
  const drawer = stop.querySelector('.mail-drawer');
  const notice = stop.querySelector('.mail-loading');
  const stamp = button.querySelector('canvas');
  let loading, game, animation = 0;
  illustrate(stamp);
  function animateStamp() {
    if (animation || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const start = performance.now();
    function draw(now) {
      const t = Math.min(1, (now - start) / 1100);
      illustrate(stamp, t * Math.PI * 2);
      animation = t < 1 ? requestAnimationFrame(draw) : 0;
    }
    animation = requestAnimationFrame(draw);
  }
  button.addEventListener('pointerenter', animateStamp);
  button.addEventListener('focus', animateStamp);
  button.addEventListener('click', async () => {
    const opening = drawer.hidden;
    drawer.hidden = !opening;
    button.setAttribute('aria-expanded', String(opening));
    setLabel(opening ? 'Close Air Mail' : 'Open Air Mail');
    if (!opening) { game?.pause(); return; }
    if (!loading) {
      notice.textContent = 'Loading Air Mail…';
      loading = import('./arcade.js?v=6').then(module => module.mountAirMail(stop.querySelector('.mail-game-host')));
    }
    try {
      game = await loading;
      notice.textContent = '';
      if (!drawer.hidden) game.open();
    } catch {
      loading = null;
      stop.querySelector('.mail-game-host').replaceWith(Object.assign(document.createElement('div'), {className: 'mail-game-host'}));
      notice.textContent = 'Air Mail could not load. Close and reopen to retry.';
    }
  });
}

const globeStop = document.querySelector('.globe-panel .air-mail-stop');
if (globeStop) installStamp(globeStop);
