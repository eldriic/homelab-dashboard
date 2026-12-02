// Intro « Bonjour [prénom] » : le texte apparaît, puis la page se dévoile derrière.
// Un clic, une touche ou la molette la passent. Rien à faire si <html> n'a pas la classe intro.
(() => {
  const root = document.documentElement;
  const hello = document.getElementById('hello');
  if (!hello || !root.classList.contains('intro')) return;
  window.__introOk = true; // désarme le filet de index.html

  const HOLD = 1900;     // durée minimale d'affichage du « Bonjour »
  const MAX_WAIT = 3200; // on n'attend pas la photo de fond plus longtemps
  let t0 = 0;
  let done = false;

  function finish() {
    if (done) return;
    done = true;
    hello.classList.add('out');
    root.classList.remove('intro');
    for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) removeEventListener(ev, finish, true);
    setTimeout(() => hello.remove(), 1100);
  }
  for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(ev, finish, { capture: true, passive: true });

  // On sort quand le « Bonjour » a été lu ET que la photo est arrivée (ou au plus tard MAX_WAIT).
  const bg = document.getElementById('bg');
  const bgReady = () => bg.style.backgroundImage && !bg.classList.contains('loading');
  function wait() {
    if (done) return;
    const t = performance.now() - t0;
    if ((t >= HOLD && bgReady()) || t >= MAX_WAIT) finish();
    else setTimeout(wait, 100);
  }
  // Onglet ouvert en arrière-plan : l'intro attend que la page soit réellement affichée.
  function start() {
    t0 = performance.now();
    requestAnimationFrame(() => requestAnimationFrame(() => hello.classList.add('in')));
    wait();
  }
  if (document.visibilityState === 'visible') start();
  else document.addEventListener('visibilitychange', function once() {
    if (document.visibilityState !== 'visible') return;
    document.removeEventListener('visibilitychange', once);
    start();
  });
})();
