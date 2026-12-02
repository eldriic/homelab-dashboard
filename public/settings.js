// Écran Paramètres (roue crantée) : mot de passe, clés, favoris, apps.
// Les secrets ne sont jamais relus : le serveur dit seulement s'ils sont configurés.
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dlg = $('setDlg');
const body = $('setBody');

async function api(url, payload) {
  const opt = payload === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Accueil': '1' }, body: JSON.stringify(payload),
  };
  const r = await fetch(url, { credentials: 'same-origin', ...opt });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(out.error ?? `erreur ${r.status}`), { status: r.status });
  return out;
}

const SECRET_LABELS = {
  unsplashKey: 'Clé d’accès Unsplash (Access Key)',
  thingsEmail: 'Things Cloud : e-mail',
  thingsPassword: 'Things Cloud : mot de passe',
  claudeSessionKey: 'Usage Claude : cookie sessionKey de claude.ai',
};
const iconPreview = icon => (!icon ? '' : /^https:\/\//.test(icon) ? icon
  : /^http:\/\//.test(icon) ? '' : `https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/png/${icon}.png`);

let data = null;     // dernier état renvoyé par le serveur
let draft = null;    // modifications en cours
let dirty = false;
let editing = null;  // { ci, ai } : app ouverte en édition

const clone = o => structuredClone(o);
function resetDraft() {
  draft = { general: clone(data.general), favorites: clone(data.favorites), categories: clone(data.categories), secrets: {} };
  dirty = false;
  editing = null;
}
function setDirty() {
  dirty = true;
  const s = $('setSave');
  if (s) { s.disabled = false; $('setMsg').textContent = 'Modifications non enregistrées'; $('setMsg').className = 'set-msg'; }
}

// ---------- vues ----------
function viewAuth(configured, error = '') {
  body.innerHTML = configured ? `
    <form class="set-auth" id="setLogin" autocomplete="on">
      <p>Entre le mot de passe des paramètres.</p>
      <input type="text" name="username" value="accueil" autocomplete="username" hidden>
      <label class="fld"><span>Mot de passe</span><input type="password" name="pw" autocomplete="current-password" required></label>
      <p class="set-err" role="alert">${esc(error)}</p>
      <button class="btn primary" type="submit">Se connecter</button>
    </form>` : `
    <form class="set-auth" id="setSetup" autocomplete="on">
      <p>Premier passage : choisis le mot de passe qui protégera les paramètres (10 caractères au moins).
      Toute personne qui l’a peut changer les clés et les apps.</p>
      <input type="text" name="username" value="accueil" autocomplete="username" hidden>
      <label class="fld"><span>Nouveau mot de passe</span><input type="password" name="pw" autocomplete="new-password" minlength="10" required></label>
      <label class="fld"><span>Confirmation</span><input type="password" name="pw2" autocomplete="new-password" minlength="10" required></label>
      <p class="set-err" role="alert">${esc(error)}</p>
      <button class="btn primary" type="submit">Créer le mot de passe</button>
      <p class="help" style="margin-top:18px">Seul sur ton réseau ? Tu peux t’en passer : n’importe qui sur le réseau pourra alors modifier les paramètres. Réactivable à tout moment.</p>
      <button class="btn ghost" type="button" data-act="setup-open">Continuer sans mot de passe</button>
    </form>`;
  body.querySelector('input[type=password]').focus();
}

const field = (label, key, val, { type = 'text', ph = '', help = '' } = {}) => `
  <label class="fld"><span>${label}</span><input type="${type}" data-g="${key}" value="${esc(val)}" placeholder="${esc(ph)}" autocomplete="off">${help ? `<small>${help}</small>` : ''}</label>`;

function secretField(key, test) {
  const st = data.secrets[key];
  const pending = draft.secrets[key];
  const status = pending === null ? '<b class="warn">sera effacé à l’enregistrement</b>'
    : pending ? '<b class="warn">nouvelle valeur à enregistrer</b>'
      : st === 'settings' ? '<b class="ok">configuré</b>'
        : st === 'env' ? '<b class="ok">défini par variable d’environnement</b>' : '<b>non configuré</b>';
  const isMail = key === 'thingsEmail';
  return `<div class="fld secret">
    <span>${SECRET_LABELS[key]} · ${status}</span>
    <div class="row">
      <input type="${isMail ? 'email' : 'password'}" data-secret="${key}" placeholder="${st ? 'Remplacer par une nouvelle valeur' : 'Coller la valeur'}" autocomplete="off" spellcheck="false">
      ${st === 'settings' ? `<button type="button" class="btn" data-act="secret-clear" data-key="${key}">Effacer</button>` : ''}
      ${test ? `<button type="button" class="btn" data-test="${test}">Tester</button>` : ''}
    </div>
    ${test ? `<small class="test-out" data-out="${test}"></small>` : ''}
  </div>`;
}

function appOptions(selected) {
  const opts = draft.categories.flatMap(c => c.apps.map(a => `<option value="${esc(a.id)}" ${a.id === selected ? 'selected' : ''}>${esc(a.name)}${a.id ? '' : ' (nouvelle)'}</option>`));
  return `<option value="">—</option>${opts.join('')}`;
}

function appEditor(a, ci, ai) {
  const checkUrl = typeof a.check === 'string' ? a.check : '';
  return `<div class="app-edit">
    <label class="fld"><span>Nom</span><input data-app="name" value="${esc(a.name)}" required></label>
    <label class="fld"><span>Adresse (URL)</span><input data-app="url" type="url" value="${esc(a.url)}" placeholder="http://192.168.1.10:8080"></label>
    <label class="fld"><span>Sous-titre</span><input data-app="sub" value="${esc(a.sub)}" placeholder="facultatif"></label>
    <label class="fld"><span>Nom court (tuile favori)</span><input data-app="short" value="${esc(a.short ?? '')}" maxlength="20" placeholder="facultatif"></label>
    <label class="fld"><span>Icône</span><input data-app="icon" value="${esc(a.icon)}" placeholder="proxmox, jellyfin… ou URL d’image">
      <small>Nom d’icône <a href="https://dashboardicons.com" target="_blank" rel="noopener">dashboard-icons</a> ou URL.</small></label>
    <label class="fld"><span>Catégorie</span><select data-app="cat">${draft.categories.map((c, i) => `<option value="${i}" ${i === ci ? 'selected' : ''}>${esc(c.name || `Catégorie ${i + 1}`)}</option>`).join('')}</select></label>
    <label class="chk"><input type="checkbox" data-app="checkOn" ${a.check === false ? '' : 'checked'}> Vérifier qu’elle répond (pastille verte / rouge)</label>
    <label class="fld" ${a.check === false ? 'hidden' : ''}><span>URL à vérifier, si différente</span><input data-app="checkUrl" type="url" value="${esc(checkUrl)}" placeholder="facultatif"></label>
    <div class="row end"><button type="button" class="btn" data-act="app-done" data-ci="${ci}" data-ai="${ai}">OK</button></div>
  </div>`;
}

function viewMain() {
  const g = draft.general;
  const f = draft.favorites;
  const cats = draft.categories.map((c, ci) => `
    <div class="cat-ed">
      <div class="row">
        <input class="cat-name" data-cat-name="${ci}" value="${esc(c.name)}" placeholder="Nom de la catégorie" aria-label="Nom de la catégorie">
        <button type="button" class="ib" data-act="cat-up" data-ci="${ci}" aria-label="Monter la catégorie" ${ci === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" class="ib" data-act="cat-down" data-ci="${ci}" aria-label="Descendre la catégorie" ${ci === draft.categories.length - 1 ? 'disabled' : ''}>↓</button>
        <button type="button" class="ib del" data-act="cat-del" data-ci="${ci}" aria-label="Supprimer la catégorie">×</button>
      </div>
      <ul class="app-list">${c.apps.map((a, ai) => {
        const open = editing && editing.ci === ci && editing.ai === ai;
        const ic = iconPreview(a.icon);
        return `<li class="${open ? 'open' : ''}">
          <div class="row">
            ${ic ? `<img src="${esc(ic)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">` : '<i class="noic"></i>'}
            <button type="button" class="app-sum" data-act="app-edit" data-ci="${ci}" data-ai="${ai}"><b>${esc(a.name || 'Nouvelle app')}</b><small>${esc(a.url || 'adresse à renseigner')}</small></button>
            <button type="button" class="ib" data-act="app-up" data-ci="${ci}" data-ai="${ai}" aria-label="Monter ${esc(a.name)}" ${ai === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="ib" data-act="app-down" data-ci="${ci}" data-ai="${ai}" aria-label="Descendre ${esc(a.name)}" ${ai === c.apps.length - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="ib del" data-act="app-del" data-ci="${ci}" data-ai="${ai}" aria-label="Supprimer ${esc(a.name)}">×</button>
          </div>
          ${open ? appEditor(a, ci, ai) : ''}
        </li>`;
      }).join('')}</ul>
      <button type="button" class="btn ghost" data-act="app-add" data-ci="${ci}">+ Ajouter une app</button>
    </div>`).join('');

  body.innerHTML = `
  <section>
    <h4>Général</h4>
    ${field('Prénom (« Bonjour … » à l’ouverture)', 'name', g.name, { ph: 'facultatif' })}
    <div class="fld"><span>To do et Avancement (grand écran)</span>
      <div class="seg" role="radiogroup" aria-label="Position de To do et Avancement">
        <label><input type="radio" name="layout" value="bottom" ${g.layout !== 'top' ? 'checked' : ''}><span>En bas</span></label>
        <label><input type="radio" name="layout" value="top" ${g.layout === 'top' ? 'checked' : ''}><span>En haut</span></label>
      </div>
      <small>Les boutons « i » et Paramètres passent du côté opposé.</small></div>
  </section>

  <section>
    <h4>Fond d’écran</h4>
    ${secretField('unsplashKey', 'unsplash')}
    <small class="help">Clé gratuite sur <a href="https://unsplash.com/oauth/applications" target="_blank" rel="noopener">unsplash.com/oauth/applications</a> (« New Application », puis « Access Key »).</small>
    ${field('Thème des photos', 'unsplashQuery', g.unsplashQuery, { ph: 'landscape, mountains, travel…' })}
  </section>

  <section>
    <h4>Favoris (4 apps en haut)</h4>
    <div class="seg" role="radiogroup" aria-label="Choix des favoris">
      <label><input type="radio" name="favmode" value="auto" ${f.mode === 'auto' ? 'checked' : ''}><span>Les plus utilisées</span></label>
      <label><input type="radio" name="favmode" value="manual" ${f.mode === 'manual' ? 'checked' : ''}><span>Choisies</span></label>
    </div>
    <small class="help">${f.mode === 'auto'
      ? 'Les 4 apps les plus cliquées sur 30 jours. Celles choisies ci-dessous complètent tant qu’il n’y a pas assez de clics.'
      : 'Toujours ces 4 apps, dans cet ordre.'}</small>
    <div class="fav-pick">${[0, 1, 2, 3].map(i => `<label class="fld"><span>${i + 1}</span><select data-fav="${i}">${appOptions(f.apps[i])}</select></label>`).join('')}</div>
  </section>

  <section>
    <h4>Apps</h4>
    ${cats || '<p class="help">Aucune app pour l’instant.</p>'}
    <button type="button" class="btn" data-act="cat-add">+ Ajouter une catégorie</button>
  </section>

  <section>
    <h4>Intégrations</h4>
    <div class="fld"><span>Prometheus (graphiques et sondes)</span>
      <div class="row"><input type="url" data-g="prometheusUrl" value="${esc(g.prometheusUrl)}" placeholder="http://192.168.1.20:9090" autocomplete="off"><button type="button" class="btn" data-test="prometheus">Tester</button></div>
      <small class="test-out" data-out="prometheus"></small></div>
    ${field('Grafana (lien des sondes)', 'grafanaUrl', g.grafanaUrl, { type: 'url', ph: 'facultatif' })}
    ${field('Tableau Grafana des sondes (identifiant)', 'grafanaProbeDashboard', g.grafanaProbeDashboard, { ph: 'facultatif' })}
    ${secretField('thingsEmail')}
    ${secretField('thingsPassword', 'things')}
    <small class="help">Things n’a pas d’API officielle : Accueil passe par Things Cloud avec ton compte.</small>
    ${field('Zone Things affichée', 'thingsArea', g.thingsArea, { ph: 'vide = Aujourd’hui' })}
    ${field('Lien du titre « To do »', 'todoUrl', g.todoUrl, { ph: 'facultatif (things:///… ou https://…)' })}
  </section>

  <section>
    <h4>Pastille IA (en haut)</h4>
    <div class="seg" role="radiogroup" aria-label="Pastille IA">
      <label><input type="radio" name="ai" value="claude" ${g.aiProvider === 'claude' ? 'checked' : ''}><span>Usage Claude</span></label>
      <label><input type="radio" name="ai" value="link" ${g.aiProvider === 'link' ? 'checked' : ''}><span>Lien seul</span></label>
      <label><input type="radio" name="ai" value="none" ${g.aiProvider === 'none' ? 'checked' : ''}><span>Masquée</span></label>
    </div>
    ${g.aiProvider === 'claude' ? `
    <small class="help">Jauge de ton abonnement Claude (session de 5 h et semaine) ; un clic ouvre une nouvelle discussion.</small>
    ${secretField('claudeSessionKey', 'claude')}
    <small class="help">Cookie <code>sessionKey</code> de claude.ai : il donne accès à tout le compte, ne le mets que sur un serveur à toi.</small>` : ''}
    ${g.aiProvider === 'link' ? `
    <small class="help">Un bouton vers l’IA de ton choix, sans jauge (ChatGPT, Gemini, Mistral… ne publient pas l’usage de leurs abonnements).</small>
    ${field('Nom affiché', 'aiName', g.aiName, { ph: 'ChatGPT' })}
    ${field('Adresse', 'aiUrl', g.aiUrl, { type: 'url', ph: 'https://chatgpt.com/' })}` : ''}
  </section>

  <section>
    <h4>Sécurité</h4>
    ${data.auth === 'open' ? `
    <p class="help warn-box">Paramètres sans mot de passe : n’importe qui sur ton réseau peut modifier les clés et les apps.</p>
    <form class="pw-form" id="setPwOn" autocomplete="on">
      <input type="text" name="username" value="accueil" autocomplete="username" hidden>
      <label class="fld"><span>Activer un mot de passe (10 caractères au moins)</span><input type="password" name="next" autocomplete="new-password" minlength="10" required></label>
      <div class="row"><button class="btn" type="submit">Activer le mot de passe</button></div>
      <small class="test-out" data-out="pw"></small>
    </form>` : `
    <form class="pw-form" id="setPw" autocomplete="on">
      <input type="text" name="username" value="accueil" autocomplete="username" hidden>
      <label class="fld"><span>Mot de passe actuel</span><input type="password" name="cur" autocomplete="current-password"></label>
      <label class="fld"><span>Nouveau (10 caractères au moins)</span><input type="password" name="next" autocomplete="new-password" minlength="10"></label>
      <div class="row">
        <button class="btn" type="submit">Changer le mot de passe</button>
        <button class="btn ghost" type="button" data-act="pw-off">Désactiver le mot de passe</button>
        <button class="btn ghost" type="button" data-act="logout">Se déconnecter</button>
      </div>
      <small class="help">Pour désactiver, saisis d’abord le mot de passe actuel.</small>
      <small class="test-out" data-out="pw"></small>
    </form>`}
    <small class="help">Nœuds du graphique CPU (${data.advanced.nodes}) et lignes de la frise (${data.advanced.statusRows}) : réglages avancés dans le fichier de config.</small>
  </section>

  <footer class="set-foot">
    <span class="set-msg" id="setMsg" role="status">${dirty ? 'Modifications non enregistrées' : ''}</span>
    <button type="button" class="btn" data-act="cancel">Annuler</button>
    <button type="button" class="btn primary" id="setSave" ${dirty ? '' : 'disabled'}>Enregistrer</button>
  </footer>`;
}

function render() { if (data) viewMain(); }

// ---------- ouverture ----------
async function open() {
  if (!dlg.showModal) return;
  body.innerHTML = '<p class="help">Chargement…</p>';
  if (!dlg.open) dlg.showModal();
  try {
    const st = await api('/api/settings/status');
    if (!st.configured || !st.loggedIn) return viewAuth(st.configured);
    data = await api('/api/settings');
    resetDraft();
    render();
    dlg.querySelector('.close').focus();
  } catch (e) {
    body.innerHTML = `<p class="set-err">${esc(e.message)}</p>`;
  }
}
function close() {
  if (dirty && !confirm('Fermer sans enregistrer les modifications ?')) return;
  dirty = false;
  dlg.close();
}
$('gearBtn').addEventListener('click', open);
dlg.querySelector('.close').addEventListener('click', close);
dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
dlg.addEventListener('cancel', e => { e.preventDefault(); close(); }); // touche Échap

// ---------- connexion / création du mot de passe ----------
body.addEventListener('submit', async e => {
  const f = e.target;
  e.preventDefault();
  const btn = f.querySelector('button[type=submit]');
  btn.disabled = true;
  try {
    if (f.id === 'setSetup') {
      if (f.pw.value !== f.pw2.value) throw new Error('les deux mots de passe diffèrent');
      await api('/api/settings/setup', { password: f.pw.value });
      return open();
    }
    if (f.id === 'setLogin') {
      await api('/api/settings/login', { password: f.pw.value });
      return open();
    }
    if (f.id === 'setPwOn') {
      await api('/api/settings/password-on', { next: f.next.value });
      data = await api('/api/settings');
      if (!dirty) resetDraft();
      render();
      body.querySelector('[data-out=pw]').textContent = 'Mot de passe activé.';
      return;
    }
    if (f.id === 'setPw') {
      await api('/api/settings/password', { current: f.cur.value, next: f.next.value });
      f.reset();
      body.querySelector('[data-out=pw]').textContent = 'Mot de passe changé, les autres sessions sont fermées.';
    }
  } catch (err) {
    const out = f.querySelector('.set-err') ?? body.querySelector('[data-out=pw]');
    if (out) { out.textContent = err.message; out.classList.add('bad'); }
  } finally {
    btn.disabled = false;
  }
});

// ---------- saisie ----------
body.addEventListener('input', e => {
  const t = e.target;
  if (!draft || t.closest('form')) return;
  if (t.dataset.g) draft.general[t.dataset.g] = t.value;
  else if (t.dataset.secret) {
    if (t.value.trim()) draft.secrets[t.dataset.secret] = t.value.trim();
    else delete draft.secrets[t.dataset.secret];
  } else if (t.dataset.catName) draft.categories[+t.dataset.catName].name = t.value;
  else if (t.dataset.app && editing) {
    const a = draft.categories[editing.ci].apps[editing.ai];
    const k = t.dataset.app;
    if (k === 'checkOn') {
      a.check = t.checked ? (body.querySelector('[data-app=checkUrl]')?.value.trim() || true) : false;
      body.querySelector('[data-app=checkUrl]').closest('label').hidden = !t.checked;
    } else if (k === 'checkUrl') a.check = t.value.trim() || true;
    else if (k === 'cat') {
      const to = +t.value;
      draft.categories[editing.ci].apps.splice(editing.ai, 1);
      draft.categories[to].apps.push(a);
      editing = { ci: to, ai: draft.categories[to].apps.length - 1 };
      setDirty();
      return render();
    } else {
      a[k] = t.value;
      if (k === 'name' || k === 'url') {
        const sum = body.querySelector('li.open .app-sum');
        if (sum) sum.innerHTML = `<b>${esc(a.name || 'Nouvelle app')}</b><small>${esc(a.url || 'adresse à renseigner')}</small>`;
      }
    }
  } else if (t.name === 'favmode') { draft.favorites.mode = t.value; setDirty(); return render(); }
  else if (t.name === 'layout') draft.general.layout = t.value;
  else if (t.name === 'ai') { draft.general.aiProvider = t.value; setDirty(); return render(); }
  else if (t.dataset.fav) {
    const apps = [0, 1, 2, 3].map(i => body.querySelector(`[data-fav="${i}"]`).value);
    draft.favorites.apps = apps;
  } else return;
  setDirty();
});

// ---------- actions ----------
const swap = (arr, i, j) => { [arr[i], arr[j]] = [arr[j], arr[i]]; };
body.addEventListener('click', async e => {
  const b = e.target.closest('button[data-act], button[data-test], #setSave');
  if (b?.dataset.act === 'setup-open') {
    if (!confirm('Sans mot de passe, n’importe qui sur ton réseau pourra modifier les paramètres. Continuer ?')) return;
    try { await api('/api/settings/setup', { open: true }); return open(); }
    catch (err) { const o = body.querySelector('.set-err'); if (o) o.textContent = err.message; return; }
  }
  if (!b || !draft && b.dataset.act !== 'logout') return;
  const ci = +b.dataset.ci, ai = +b.dataset.ai;
  const cats = draft?.categories;
  switch (b.dataset.act) {
    case 'cat-add': cats.push({ name: '', apps: [] }); editing = null; break;
    case 'cat-up': swap(cats, ci, ci - 1); editing = null; break;
    case 'cat-down': swap(cats, ci, ci + 1); editing = null; break;
    case 'cat-del':
      if (cats[ci].apps.length && !confirm(`Supprimer « ${cats[ci].name} » et ses ${cats[ci].apps.length} apps ?`)) return;
      cats.splice(ci, 1); editing = null; break;
    case 'app-add':
      cats[ci].apps.push({ id: '', name: '', sub: '', url: '', icon: '' });
      editing = { ci, ai: cats[ci].apps.length - 1 }; break;
    case 'app-edit':
      editing = editing && editing.ci === ci && editing.ai === ai ? null : { ci, ai };
      render(); return;
    case 'app-done': editing = null; render(); return;
    case 'app-up': swap(cats[ci].apps, ai, ai - 1); editing = null; break;
    case 'app-down': swap(cats[ci].apps, ai, ai + 1); editing = null; break;
    case 'app-del':
      if (!confirm(`Supprimer « ${cats[ci].apps[ai].name || 'cette app'} » ?`)) return;
      cats[ci].apps.splice(ai, 1); editing = null; break;
    case 'secret-clear': draft.secrets[b.dataset.key] = null; break;
    case 'cancel': resetDraft(); render(); return;
    case 'pw-off': {
      const cur = body.querySelector('#setPw [name=cur]');
      const out = body.querySelector('[data-out=pw]');
      if (!cur.value) { out.textContent = 'Saisis le mot de passe actuel pour le désactiver.'; out.className = 'test-out bad'; cur.focus(); return; }
      if (!confirm('Désactiver le mot de passe ? N’importe qui sur ton réseau pourra modifier les paramètres.')) return;
      try {
        await api('/api/settings/password-off', { current: cur.value });
        data = await api('/api/settings');
        if (!dirty) resetDraft();
        render();
      } catch (err) { out.textContent = err.message; out.className = 'test-out bad'; }
      return;
    }
    case 'logout':
      if (dirty && !confirm('Se déconnecter sans enregistrer ?')) return;
      await api('/api/settings/logout', {}).catch(() => {});
      dirty = false; data = null; draft = null;
      return viewAuth(true);
    default:
      if (b.dataset.test) return test(b);
      if (b.id === 'setSave') return save(b);
      return;
  }
  setDirty();
  render();
});

async function test(b) {
  const out = body.querySelector(`[data-out="${b.dataset.test}"]`);
  if (dirty) { out.textContent = 'Enregistre d’abord : le test utilise les valeurs enregistrées.'; out.className = 'test-out bad'; return; }
  b.disabled = true; out.textContent = 'Test en cours…'; out.className = 'test-out';
  try {
    const r = await api('/api/settings/test', { what: b.dataset.test });
    out.textContent = r.message; out.className = `test-out ${r.ok ? 'good' : 'bad'}`;
  } catch (err) { out.textContent = err.message; out.className = 'test-out bad'; }
  b.disabled = false;
}

async function save(b) {
  const msg = $('setMsg');
  b.disabled = true; msg.textContent = 'Enregistrement…'; msg.className = 'set-msg';
  const bgChanged = draft.general.unsplashQuery !== data.general.unsplashQuery || 'unsplashKey' in draft.secrets;
  try {
    // les id des nouvelles apps sont tirés du nom côté serveur ; les favoris « — » sont retirés
    const payload = {
      general: draft.general,
      categories: draft.categories,
      favorites: { mode: draft.favorites.mode, apps: draft.favorites.apps.filter(Boolean) },
      secrets: draft.secrets,
    };
    data = await api('/api/settings', payload);
    resetDraft();
    render();
    $('setMsg').textContent = 'Enregistré'; $('setMsg').className = 'set-msg good';
    document.documentElement.classList.toggle('layout-top', data.general.layout === 'top');
    dispatchEvent(new Event('accueil:settings'));
    if (bgChanged) {
      fetch('/api/background/next', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Accueil': '1' }, body: '{}' })
        .then(() => dispatchEvent(new Event('accueil:settings'))).catch(() => {});
    }
  } catch (err) {
    if (err.status === 401) { dirty = false; return viewAuth(true, 'Session expirée : reconnecte-toi (tes modifications sont perdues).'); }
    msg.textContent = err.message; msg.className = 'set-msg bad';
    b.disabled = false;
  }
}
