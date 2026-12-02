const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const getJson = async url => { const r = await fetch(url); if (!r.ok) throw new Error(`${url} : ${r.status}`); return r.json(); };
const mobile = matchMedia('(max-width: 760px)');

// ---------- horloge ----------
const pad = n => String(n).padStart(2, '0');
function tick() {
  const d = new Date();
  $('clock').textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  $('date').textContent = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}
tick();
setInterval(tick, 5000);

// ---------- usage Claude ----------
const hm = iso => { const d = new Date(iso); return isNaN(d) ? '' : `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
function resetLabel(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return hm(iso);
  return `${d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')} ${hm(iso)}`;
}
async function loadClaude() {
  let u;
  try { u = await getJson('/api/claude'); } catch { return; }
  const el = $('cu');
  // simple lien vers une autre IA (réglage « Lien seul ») : pas de jauge
  const lien = u.actif && u.mode === 'lien';
  el.classList.toggle('lien', lien);
  if (lien) {
    el.hidden = false;
    el.href = u.url;
    $('cuName').textContent = u.nom;
    $('cuPct').textContent = ''; $('cuReset').textContent = ''; $('cuWeek').textContent = '';
    el.title = `Ouvrir ${u.nom}`;
    return;
  }
  if (!u.actif || !u.session) { el.hidden = true; return; }
  el.hidden = false;
  el.href = 'https://claude.ai/new';
  $('cuName').textContent = 'Claude';
  const s = u.session;
  $('cuPct').textContent = `${s.pct} %`;
  $('cuReset').textContent = s.reset ? ` · reset ${resetLabel(s.reset)}` : '';
  $('cuBar').style.width = `${s.pct}%`;
  el.classList.toggle('hot', s.pct >= 80);
  $('cuWeek').textContent = u.semaine ? `semaine ${u.semaine.pct} %${u.semaine.reset ? ` · reset ${resetLabel(u.semaine.reset)}` : ''}` : '';
  el.title = u.erreur ? `Usage Claude : dernière valeur connue (${u.erreur})` : 'Nouvelle discussion Claude';
}
loadClaude();
setInterval(loadClaude, 2 * 60_000);

// ---------- fond ----------
let currentBg = null;
async function loadBackground(force = false) {
  const bg = $('bg');
  let p;
  try { p = await getJson('/api/background'); } catch { return; }
  $('moonBtn').setAttribute('aria-pressed', p?.mode === 'dark');
  if (!p?.raw || (p.raw === currentBg && !force)) return;
  currentBg = p.raw;
  if (p.color) bg.style.backgroundColor = p.color;
  const w = Math.min(2560, Math.ceil(Math.max(screen.width, screen.height) * devicePixelRatio / 100) * 100);
  const src = `${p.raw}&w=${w}&q=80&fm=jpg&fit=max`;
  const img = new Image();
  bg.classList.add('loading');
  img.onload = () => { bg.style.backgroundImage = `url("${src}")`; bg.classList.remove('loading'); };
  img.onerror = () => bg.classList.remove('loading');
  img.src = src;
  $('infoPop').innerHTML = `
    <b>${esc(p.location || p.description || 'Photo du jour')}</b><br>
    <small>Photo de <a href="${esc(p.authorUrl)}" target="_blank" rel="noopener">${esc(p.author)}</a>
    sur <a href="${esc(p.photoUrl)}" target="_blank" rel="noopener">Unsplash</a> · change toutes les heures</small>
    <button type="button" class="next" id="bgNext">Autre photo</button>`;
}
// bouton « Autre photo » de la bulle i (le contenu de la bulle est réécrit à chaque photo, d'où la délégation)
$('infoPop').addEventListener('click', async e => {
  const b = e.target.closest('#bgNext');
  if (!b || b.disabled) return;
  b.disabled = true; b.textContent = 'Chargement…';
  try {
    const r = await fetch('/api/background/next', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Accueil': '1' }, body: '{}',
    });
    if (!r.ok) throw new Error(r.status);
    const p = await r.json();
    if (p.raw === currentBg) throw new Error('même photo');
    await loadBackground();
  } catch {
    b.textContent = 'Réessaie dans un instant';
    setTimeout(() => { b.disabled = false; b.textContent = 'Autre photo'; }, 3000);
  }
});
// bouton lune : bascule fonds sombres / photo normale (réglage partagé avec Paramètres)
$('moonBtn').addEventListener('click', async () => {
  const b = $('moonBtn');
  const on = b.getAttribute('aria-pressed') !== 'true';
  b.disabled = true;
  try {
    const r = await fetch('/api/background/dark', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Accueil': '1' }, body: JSON.stringify({ on }),
    });
    if (r.ok) await loadBackground();
  } finally { b.disabled = false; }
});
$('infoBtn').addEventListener('click', () => {
  const open = $('info').classList.toggle('open');
  $('infoBtn').setAttribute('aria-expanded', open);
});
document.addEventListener('click', e => { if (!$('info').contains(e.target)) $('info').classList.remove('open'); });

// ---------- apps ----------
let apps = null;
const statusClass = s => (s === true ? 'up' : s === false ? 'down' : '');
const statusTitle = s => (s === true ? 'en ligne' : s === false ? 'hors ligne' : 'non vérifié');

function track(e) {
  const a = e.target.closest('a[data-id]');
  if (a) navigator.sendBeacon('/api/click', new Blob([a.dataset.id], { type: 'text/plain' }));
}
document.addEventListener('click', track);
document.addEventListener('auxclick', track);

function renderApps() {
  $('fav').innerHTML = apps.favorites.map(a => `
    <a class="tile" href="${esc(a.url)}" target="_blank" rel="noopener" data-id="${esc(a.id)}" title="${esc(a.name)} · ${statusTitle(a.status)}">
      <div class="ic panel"><img src="${esc(a.icon)}" alt="" loading="lazy"><i class="dot ${statusClass(a.status)}"></i></div>
      <span>${esc(a.short)}</span>
    </a>`).join('');
  renderCats($('search').value);
}

function renderCats(filter = '') {
  const q = filter.trim().toLowerCase();
  const match = a => !q || `${a.name} ${a.sub}`.toLowerCase().includes(q);
  const html = apps.categories
    .map(c => ({ ...c, apps: c.apps.filter(match) }))
    .filter(c => c.apps.length)
    .map(c => `<div class="cat"><h2>${esc(c.name)}</h2><div class="grid">${c.apps.map(a => `
      <a class="app panel" href="${esc(a.url)}" target="_blank" rel="noopener" data-id="${esc(a.id)}" title="${statusTitle(a.status)}">
        <img src="${esc(a.icon)}" alt="" loading="lazy">
        <div><b>${esc(a.name)}</b><small>${esc(a.sub)}</small></div>
        <i class="st ${statusClass(a.status)}"></i>
      </a>`).join('')}</div></div>`).join('');
  $('cats').innerHTML = html || `<p class="noresult">Aucune app ne correspond à « ${esc(filter)} ».</p>`;
}

async function loadApps() {
  try { apps = await getJson('/api/apps'); renderApps(); }
  catch (e) { $('cats').innerHTML = `<p class="err">Apps indisponibles : ${esc(e.message)}</p>`; }
}

$('search').addEventListener('input', e => apps && renderCats(e.target.value));
$('search').addEventListener('keydown', e => {
  if (e.key === 'Enter') { const first = $('cats').querySelector('a.app'); if (first) first.click(); }
  if (e.key === 'Escape') { e.target.value = ''; renderCats(); e.target.blur(); }
});
document.addEventListener('keydown', e => {
  if (e.key === '/' && document.activeElement !== $('search') && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    $('apps').scrollIntoView();
    $('search').focus();
  }
});

// ---------- santé (Prometheus) ----------
function linePath(points, w, h, max) {
  let d = '', pen = false;
  points.forEach((v, i) => {
    if (v === null) { pen = false; return; }
    const x = (i * w / (points.length - 1)).toFixed(1);
    const y = (h - Math.min(v, max) / max * h).toFixed(1);
    d += `${pen ? 'L' : 'M'}${x},${y}`;
    pen = true;
  });
  return d;
}

function renderHealth(h) {
  const W = 300, H = 82;
  const peak = Math.max(10, ...h.nodes.flatMap(n => n.points.filter(v => v !== null)));
  const max = Math.min(100, Math.ceil(peak * 1.25 / 10) * 10);
  let svg = `<line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" stroke="rgba(255,255,255,.08)" stroke-dasharray="3 4"/>`;
  h.nodes.forEach((n, k) => {
    const d = linePath(n.points, W, H, max);
    if (!d) return;
    svg += `<defs><linearGradient id="f${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${n.color}" stop-opacity=".3"/><stop offset="1" stop-color="${n.color}" stop-opacity="0"/></linearGradient></defs>`;
    // remplissage segment par segment (les trous de collecte restent vides)
    for (const seg of d.split('M').filter(Boolean)) {
      const pts = seg.split('L');
      const x0 = pts[0].split(',')[0], x1 = pts[pts.length - 1].split(',')[0];
      svg += `<path d="M${seg}L${x1},86L${x0},86Z" fill="url(#f${k})"/>`;
    }
    svg += `<path d="${d}" fill="none" stroke="${n.color}" stroke-width="1.6" vector-effect="non-scaling-stroke"/>`;
  });
  $('g1').innerHTML = svg;
  $('g1legend').innerHTML = h.nodes.map(n =>
    `<span><i style="background:${esc(n.color)}"></i>${esc(n.label)} ${n.last === null ? '—' : Math.round(n.last) + ' %'}</span>`).join('') +
    `<span style="margin-left:auto">échelle ${max} %</span>`;
  const lasts = h.nodes.map(n => n.last).filter(v => v !== null);
  $('cpuNow').textContent = lasts.length ? `${Math.round(Math.max(...lasts))} %` : '–';
  $('cpuNow').title = 'Nœud le plus chargé, maintenant';

  $('g2').innerHTML = h.rows.map(r => `
    <div class="status-row"><span>${esc(r.name)}</span><div class="cells">${
      r.cells.map(c => `<i class="${c ?? ''}"></i>`).join('')}</div></div>`).join('');
  const { up, total, down } = h.probes;
  const ok = up === total && total > 0;
  $('probeNow').innerHTML = `${up}/${total}<small class="${ok ? '' : 'bad'}">${ok ? 'en ligne' : 'en panne'}</small>`;
  $('probeNow').title = down.length ? `Hors ligne : ${down.join(', ')}` : 'Toutes les sondes répondent';
  probeData = h.probes;
  if (probeDlg.open) renderProbes();
}

// ---------- détail des sondes (pop-up de la tuile Services) ----------
let probeData = null;
const probeDlg = $('probeDlg');
function renderProbes() {
  const list = probeData?.list ?? [];
  $('probeDlgTitle').innerHTML = `Services<span>${probeData ? `${probeData.up}/${probeData.total}` : ''}</span>`;
  const home = list.find(p => p.grafana)?.grafana;
  $('probeDlgGrafana').hidden = !home;
  if (home) $('probeDlgGrafana').href = home.replace(/\?.*$/, '?from=now-24h&to=now');
  if (!list.length) { $('probeList').innerHTML = `<p class="empty">Aucune sonde remontée par Prometheus.</p>`; return; }
  let html = '', group = null;
  for (const p of list) {
    if (p.group !== group) { group = p.group; html += `<h4>${esc(group)}</h4>`; }
    const tag = p.grafana ? 'a' : 'div';
    const link = p.grafana ? ` href="${esc(p.grafana)}" target="_blank" rel="noopener" title="Ouvrir dans Grafana"` : '';
    html += `<${tag} class="probe"${link}>
      <i class="st ${p.up ? 'up' : 'down'}"></i>
      <span class="pn">${esc(p.name)}<small>${esc(p.instance)}</small></span>
      <em class="${p.up ? '' : 'bad'}">${p.up ? (p.ms === null ? "en ligne" : p.ms < 1 ? "<1 ms" : `${p.ms} ms`) : 'hors ligne'}</em>
      <div class="cells">${p.cells.map(c => `<i class="${c ?? ''}"></i>`).join('')}</div>
    </${tag}>`;
  }
  $('probeList').innerHTML = html;
}
function openProbes() {
  if (!probeData || !probeDlg.showModal) return;
  renderProbes();
  probeDlg.showModal();
  probeDlg.querySelector('.close').focus();
}
$('probeTile').addEventListener('click', openProbes);
$('probeTile').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openProbes(); } });
probeDlg.querySelector('.close').addEventListener('click', () => probeDlg.close());
probeDlg.addEventListener('click', e => { if (e.target === probeDlg) probeDlg.close(); });

async function loadHealth() {
  try {
    const h = await getJson('/api/health');
    if (h.disabled) {
      $('cpuNow').textContent = '–'; $('probeNow').textContent = '–'; $('g1').innerHTML = ''; $('g1legend').innerHTML = '';
      $('g2').innerHTML = `<p class="err">Prometheus non configuré (roue crantée → Intégrations)</p>`;
      probeData = null;
      return;
    }
    renderHealth(h);
  }
  catch (e) {
    $('cpuNow').textContent = '–';
    $('probeNow').textContent = '–';
    $('g2').innerHTML = `<p class="err">Prometheus injoignable</p>`;
  }
}

// ---------- avancement ----------
function ago(iso) {
  if (!iso) return '';
  const d = new Date(iso), days = Math.floor((Date.now() - d) / 864e5);
  if (days <= 0) return 'analysé aujourd’hui';
  if (days === 1) return 'analysé hier';
  return `analysé il y a ${days} j`;
}
function nextLabel(iso) {
  if (!iso) return 'à la prochaine analyse';
  const d = new Date(iso), t = new Date();
  const h = `${d.getHours()} h`;
  return d.toDateString() === t.toDateString() ? `aujourd’hui à ${h}` : `demain à ${h}`;
}
async function loadProjects() {
  let data;
  try { data = await getJson('/api/projects'); } catch { data = { projets: [] }; }
  const list = data.projets ?? [];
  if (!list.length) {
    $('projects').innerHTML = `<p class="empty">Aucun projet suivi. Ajoute un dépôt GitHub dans <a href="/parametres#avancement">Paramètres</a>.</p>`;
    return;
  }
  $('projects').innerHTML = list.map(p => {
    const name = p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.nom)}</a>` : esc(p.nom);
    if (p.attente) {
      return `<div class="proj wait">
        <div class="proj-row"><span>${name}</span><span>–</span></div>
        <div class="bar"><i style="width:0"></i></div>
        <small>${p.erreur ? `analyse en échec : ${esc(p.erreur)}` : `${data.enCours ? 'analyse en cours' : `première analyse ${nextLabel(data.prochaine)}`}`}</small></div>`;
    }
    const pct = Math.max(0, Math.min(100, Math.round(Number(p.pourcentage) || 0)));
    const evo = Number.isFinite(p.evolution7j) ? (p.evolution7j === 0 ? 'stable sur 7 j' : `${p.evolution7j > 0 ? '+' : ''}${p.evolution7j} % sur 7 j`) : '';
    const tip = [p.finalite && `But : ${p.finalite}`, p.resume, p.prochaine && `Ensuite : ${p.prochaine}`].filter(Boolean).join('\n');
    return `<div class="proj" title="${esc(tip)}">
      <div class="proj-row"><span>${name}</span><span>${pct} %</span></div>
      <div class="bar"><i style="width:${pct}%"></i></div>
      <small>${[ago(p.analyseLe), evo, p.erreur && 'dernière analyse en échec'].filter(Boolean).join(' · ')}</small></div>`;
  }).join('');
}

// ---------- to do ----------
function shortDate(iso) {
  if (!iso) return '';
  const d = new Date(iso + (iso.length === 10 ? 'T00:00' : ''));
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((d - today) / 864e5);
  if (diff === 0) return 'auj.';
  if (diff === 1) return 'demain';
  if (diff > 1 && diff < 7) return d.toLocaleDateString('fr-FR', { weekday: 'short' });
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}
const TODO_MAX = 5;
let todoBusy = false;
let todoData = { items: [] };
const thingsLink = id => `things:///show?id=${encodeURIComponent(id)}`;
const dlg = $('todoDlg');
function todoMsg(text) {
  for (const m of document.querySelectorAll('.todo-msg')) { m.hidden = !text; m.textContent = text ?? ''; }
}
async function postJson(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Accueil': '1' }, body: JSON.stringify(body) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(out.error ?? `erreur ${r.status}`);
  return out;
}
const taskRow = t => `<li class="t" data-id="${esc(t.id)}" data-rec="${t.recurrente ? 1 : ''}">
    <button class="ck" type="button" aria-label="${t.recurrente ? 'Ouvrir dans Things' : 'Cocher'} : ${esc(t.titre)}"></button>
    <a class="lbl" href="${esc(thingsLink(t.id))}">${esc(t.titre)}${t.recurrente ? '<span class="rec" title="Récurrente : à cocher dans Things">↻</span>' : ''}${t.liste ? `<small>${esc(t.liste)}</small>` : ''}</a>
    ${t.echeance ? `<em class="${t.retard ? 'late' : ''}">${esc(shortDate(t.echeance))}</em>` : ''}
    ${t.recurrente ? '' : `<button class="del" type="button" aria-label="Supprimer : ${esc(t.titre)}" title="Mettre à la corbeille de Things"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 4h11M6.5 4V2.5h3V4M4 4l.7 9.5h6.6L12 4M6.8 6.5v4.5M9.2 6.5v4.5"/></svg></button>`}
  </li>`;
const emptyRow = data => `<li class="none"><span class="empty" style="margin:0">${data.vue && data.vue !== 'Aujourd’hui' ? `Rien dans ${esc(data.vue)}.` : 'Rien pour aujourd’hui.'}</span></li>`;

function renderTodo() {
  const data = todoData;
  const things = data.source === 'things';
  if (data.url) { $('todoTitle').href = data.url; $('todoDlgThings').href = data.url; }
  for (const f of document.querySelectorAll('.todo-add')) {
    f.hidden = !things;
    if (things) f.elements[0].placeholder = `Ajouter à ${data.vue ?? 'Aujourd’hui'}…`;
  }
  const all = data.items ?? [];
  const items = all.slice(0, TODO_MAX);
  if (!things) {
    $('todo').innerHTML = items.length
      ? items.map(t => `<li class="${t.fait ? 'done' : ''}">${esc(t.titre)}<em>${esc(shortDate(t.echeance))}</em></li>`).join('')
      : `<li class="none"><span class="empty" style="margin:0">L’app To do arrive bientôt.</span></li>`;
    return;
  }
  const rest = all.length - TODO_MAX;
  $('todo').innerHTML = items.length
    ? items.map(taskRow).join('') + (rest > 0 ? `<li class="none more"><button type="button" data-open-todo>+ ${rest} autre${rest > 1 ? 's' : ''}</button></li>` : '')
    : emptyRow(data);
  $('todoDlgTitle').innerHTML = `${esc(data.vue ?? 'To do')}<span>${all.length}</span>`;
  $('todoAll').innerHTML = all.length ? all.map(taskRow).join('') : emptyRow(data);
}
async function loadTodo() {
  if (todoBusy) return;
  try { todoData = await getJson('/api/todo'); } catch { todoData = { items: [], erreur: 'To do indisponible' }; }
  todoMsg(todoData.erreur ? `Things : ${todoData.erreur}` : '');
  renderTodo();
}

// Pop-up : le titre « To do » (et « + N autres ») ouvre toutes les tâches de la zone.
function openTodo(e) {
  if (todoData.source !== 'things' || !dlg.showModal) return; // sans Things : le lien garde son comportement
  e?.preventDefault();
  renderTodo();
  dlg.showModal();
  dlg.querySelector('.close').focus();
}
$('todoTitle').addEventListener('click', openTodo);
document.addEventListener('click', e => { if (e.target.closest('[data-open-todo]')) openTodo(e); });
dlg.querySelector('.close').addEventListener('click', () => dlg.close());
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }); // clic sur le fond
dlg.addEventListener('close', () => { if (!todoBusy) loadTodo(); });

// Cocher : même comportement dans le bloc et dans le pop-up.
document.addEventListener('click', async e => {
  const btn = e.target.closest('.todo .ck');
  if (!btn) return;
  const li = btn.closest('li');
  // Le SDK refuse d'écrire sur une tâche récurrente : on la coche dans Things.
  if (li.dataset.rec) { location.href = thingsLink(li.dataset.id); return; }
  if (li.classList.contains('busy')) return;
  li.classList.add('busy');
  todoBusy = true;
  try {
    await postJson('/api/todo/complete', { id: li.dataset.id });
    li.classList.replace('busy', 'done');
    todoMsg('');
    todoData = { ...todoData, items: todoData.items.filter(t => t.id !== li.dataset.id) };
    setTimeout(() => { todoBusy = false; loadTodo(); }, 900);
  } catch (err) {
    li.classList.remove('busy');
    todoBusy = false;
    todoMsg(err.message);
  }
});
// Poubelle : la tâche part dans la corbeille de Things (récupérable).
document.addEventListener('click', async e => {
  const btn = e.target.closest('.todo .del');
  if (!btn) return;
  const li = btn.closest('li');
  if (li.classList.contains('busy')) return;
  li.classList.add('busy', 'trashing');
  todoBusy = true;
  try {
    await postJson('/api/todo/trash', { id: li.dataset.id });
    todoMsg('');
    li.classList.add('gone');
    todoData = { ...todoData, items: todoData.items.filter(t => t.id !== li.dataset.id) };
    setTimeout(() => { todoBusy = false; loadTodo(); }, 400);
  } catch (err) {
    li.classList.remove('busy', 'trashing');
    todoBusy = false;
    todoMsg(err.message);
  }
});
for (const form of document.querySelectorAll('.todo-add')) {
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const input = form.elements[0];
    const titre = input.value.trim();
    if (!titre) return;
    input.disabled = true;
    try {
      await postJson('/api/todo', { titre });
      input.value = '';
      todoMsg('');
      await loadTodo();
    } catch (err) {
      todoMsg(err.message);
    } finally {
      input.disabled = false;
      input.focus();
    }
  });
}

// ---------- démarrage ----------
loadBackground();
loadApps();
loadHealth();
loadProjects();
loadTodo();
setInterval(loadHealth, 60_000);
setInterval(loadApps, 60_000);
setInterval(loadProjects, 10 * 60_000);
setInterval(loadTodo, 2 * 60_000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { tick(); loadHealth(); loadApps(); loadBackground(); loadTodo(); loadClaude(); }
});
mobile.addEventListener?.('change', () => loadBackground(true));
// retour depuis /parametres par « précédent » (page restaurée du cache) : on recharge pour prendre les réglages
addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
// la page reste souvent ouverte : on vérifie le créneau toutes les 5 min, sans recharger si rien n'a changé
setInterval(loadBackground, 5 * 60_000);
// et juste après chaque heure pile (5 s de marge si l'horloge du client avance sur celle du serveur)
(function atNextHour() {
  const ms = 3_600_000 - (Date.now() % 3_600_000) + 5_000;
  setTimeout(() => { loadBackground(); atNextHour(); }, ms);
})();

// ---------- aimantation accueil ↔ apps ----------
// Dès que le haut de « Toutes les apps » entre dans l'écran, un petit scroll suffit :
// vers le bas → on se cale en haut des apps ; vers le haut → retour tout en haut.
(function snapApps() {
  const apps = $('apps');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let lastY = scrollY, dir = 0, timer = 0, touching = false, target = null;

  function settle() {
    if (touching || document.querySelector('dialog[open]')) return;
    const y = scrollY;
    // si les apps sont plus courtes que l'écran, leur titre ne peut pas monter tout en haut
    const top = Math.min(apps.offsetTop, document.documentElement.scrollHeight - innerHeight);
    // le scroll s'est arrêté : une éventuelle animation est finie (ou interrompue)
    const was = target; target = null;
    if (was !== null && Math.abs(y - was) < 4) return;
    // zone de bascule : le haut des apps est visible mais pas encore en haut de l'écran
    if (y <= 2 || y >= top - 2 || y < top - innerHeight) return;
    target = dir > 0 ? top : 0;
    scrollTo({ top: target, behavior: reduce.matches ? 'auto' : 'smooth' });
  }

  addEventListener('scroll', () => {
    const y = scrollY;
    if (y !== lastY) dir = Math.sign(y - lastY);
    lastY = y;
    clearTimeout(timer);
    timer = setTimeout(settle, 140);
  }, { passive: true });
  addEventListener('touchstart', () => { touching = true; }, { passive: true });
  addEventListener('touchend', () => { touching = false; clearTimeout(timer); timer = setTimeout(settle, 140); }, { passive: true });
})();

// ---------- flèche du bas ----------
// Une fois en bas (apps calées ou fin de page), elle pointe vers le haut et ramène tout en haut.
(function downArrow() {
  const box = document.querySelector('.down'), link = box.querySelector('a'), apps = $('apps');
  const update = () => {
    const top = Math.min(apps.offsetTop, document.documentElement.scrollHeight - innerHeight);
    const up = scrollY >= top - 2 && scrollY > 0;
    box.classList.toggle('up', up);
    link.setAttribute('aria-label', up ? 'Revenir en haut' : 'Toutes les apps');
  };
  link.addEventListener('click', e => {
    if (!box.classList.contains('up')) return;
    e.preventDefault();
    scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  update();
})();
