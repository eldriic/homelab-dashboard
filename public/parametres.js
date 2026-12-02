// Page Paramètres (/parametres) : Apparence, Apps et favoris, Avancement, Intégrations, Sécurité, Avancé.
// Une section à la fois (#apparence…) ; sur iPhone, la page s'ouvre sur la liste des sections.
// Les secrets ne sont jamais relus : le serveur dit seulement s'ils sont configurés.
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const root = document.documentElement;
const body = $('setBody');
const nav = $('ppNav');
const mobile = matchMedia('(max-width: 760px)');

async function api(url, payload) {
  const opt = payload === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Accueil': '1' }, body: JSON.stringify(payload),
  };
  const r = await fetch(url, { credentials: 'same-origin', ...opt });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(out.error ?? `erreur ${r.status}`), { status: r.status });
  return out;
}

const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const SECTIONS = [
  { id: 'apparence', title: 'Apparence', icon: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>') },
  { id: 'apps', title: 'Apps et favoris', icon: svg('<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>') },
  { id: 'avancement', title: 'Avancement', icon: svg('<path d="M4 7h16M4 12h16M4 17h16" opacity=".35"/><path d="M4 7h11M4 12h6M4 17h14"/>') },
  { id: 'integrations', title: 'Intégrations', icon: svg('<path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4"/>') },
  { id: 'securite', title: 'Sécurité', icon: svg('<path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>') },
  { id: 'avance', title: 'Avancé', icon: svg('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>') },
];
const chevron = svg('<path d="M9 5l7 7-7 7"/>');

const SECRET_LABELS = {
  unsplashKey: 'Clé d’accès Unsplash (Access Key)',
  thingsEmail: 'E-mail Things Cloud',
  thingsPassword: 'Mot de passe Things Cloud',
  claudeSessionKey: 'Cookie sessionKey de claude.ai',
  githubToken: 'Jeton GitHub (lecture des dépôts)',
  claudeOauthToken: 'Jeton Claude Code (claude setup-token)',
};
const iconPreview = icon => (!icon ? '' : /^https:\/\//.test(icon) ? icon
  : /^http:\/\//.test(icon) ? '' : `https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/png/${icon}.png`);

let data = null;     // dernier état renvoyé par le serveur
let draft = null;    // modifications en cours
let editing = null;  // { ci, ai } : app ouverte en édition
let bgInfo = null;   // photo du moment (aperçu)
let projInfo = null; // dernière analyse des projets (pourcentages, erreurs)
let projEditing = null; // index du projet ouvert en édition

const clone = o => structuredClone(o);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function resetDraft() {
  draft = { general: clone(data.general), favorites: clone(data.favorites), categories: clone(data.categories), projects: clone(data.projects ?? []), secrets: {} };
  editing = null; projEditing = null;
}
/** Nombre de réglages modifiés (0 = rien à enregistrer, même après un aller-retour). */
function changes() {
  if (!draft) return 0;
  const g = Object.keys(draft.general).filter(k => !same(draft.general[k], data.general[k])).length;
  return g + !same(draft.favorites, data.favorites) + !same(draft.categories, data.categories)
    + !same(draft.projects, data.projects ?? []) + Object.keys(draft.secrets).length;
}
function refreshBar(msg, cls = '') {
  const n = changes();
  $('setSave').disabled = !n;
  $('setCancel').disabled = !n;
  $('ppBar').classList.toggle('clean', !n && !msg);
  const m = $('setMsg');
  m.className = `set-msg ${cls}`;
  m.textContent = msg ?? (n ? `${n} modification${n > 1 ? 's' : ''} non enregistrée${n > 1 ? 's' : ''}` : '');
}

// ---------- navigation ----------
const current = () => {
  const h = location.hash.slice(1);
  if (SECTIONS.some(s => s.id === h)) return h;
  return mobile.matches ? null : 'apparence'; // iPhone : liste des sections
};

function integrationsState() {
  const s = data.secrets, g = draft.general;
  const items = [Boolean(s.unsplashKey), Boolean(g.prometheusUrl), Boolean(s.thingsEmail && s.thingsPassword)];
  if (g.aiProvider === 'claude') items.push(Boolean(s.claudeSessionKey));
  return `${items.filter(Boolean).length} sur ${items.length} configurées`;
}
function navSub(id) {
  if (!data) return '';
  const n = draft.categories.reduce((t, c) => t + c.apps.length, 0);
  return {
    apparence: draft.general.name ? `Bonjour ${draft.general.name}` : 'Prénom, disposition, fond',
    apps: `${n} app${n > 1 ? 's' : ''} · ${draft.categories.length} catégorie${draft.categories.length > 1 ? 's' : ''}`,
    avancement: draft.projects.length ? `${draft.projects.length} projet${draft.projects.length > 1 ? 's' : ''} · analyse quotidienne` : 'Aucun projet suivi',
    integrations: integrationsState(),
    securite: data.auth === 'open' ? 'Sans mot de passe' : 'Protégé par mot de passe',
    avance: 'Fichier de config',
  }[id];
}
function renderNav() {
  const cur = current();
  nav.innerHTML = SECTIONS.map(s => `
    <a href="#${s.id}" class="${s.id === cur ? 'on' : ''} ${s.id === 'avance' ? 'sep' : ''}" ${s.id === cur ? 'aria-current="page"' : ''}>
      ${s.icon}<span><b>${s.title}</b><small>${esc(navSub(s.id))}</small></span>${chevron}
    </a>`).join('');
}

function renderHeader() {
  const cur = current();
  const sec = SECTIONS.find(s => s.id === cur);
  const inSection = Boolean(data) && mobile.matches && sec;
  $('ppTitle').textContent = inSection ? sec.title : 'Paramètres';
  $('ppBackTxt').textContent = inSection ? 'Paramètres' : 'Accueil';
  $('ppBack').href = inSection ? '#' : '/';
  root.classList.toggle('pp-menu', Boolean(data) && mobile.matches && !sec); // pas de liste tant qu'on n'est pas connecté
  const lock = $('ppLock');
  lock.hidden = !data;
  if (data) {
    lock.className = `pp-lock ${data.auth === 'open' ? 'warn' : 'ok'}`;
    lock.textContent = data.auth === 'open' ? 'Sans mot de passe' : 'Protégé';
  }
}

// ---------- briques ----------
const field = (label, key, val, { type = 'text', ph = '', help = '' } = {}) => `
  <label class="fld"><span>${label}</span><input type="${type}" data-g="${key}" value="${esc(val)}" placeholder="${esc(ph)}" autocomplete="off">${help ? `<small>${help}</small>` : ''}</label>`;
const card = (title, inner, aside = '') => `<section class="grp">${title ? `<h4>${title}${aside}</h4>` : ''}<div class="card">${inner}</div></section>`;
const pill = (txt, cls) => `<b class="pill ${cls}">${txt}</b>`;
const toggle = (label, key, on, help = '') => `
  <label class="fld tgl"><span class="k">${label}${help ? `<small>${help}</small>` : ''}</span>
    <input type="checkbox" role="switch" data-gb="${key}" ${on ? 'checked' : ''}><i aria-hidden="true"></i></label>`;
const seg = (label, name, opts, val, help = '') => `
  <div class="fld"><span>${label}</span>
    <div class="seg" role="radiogroup" aria-label="${esc(label)}">${opts.map(([v, t]) =>
      `<label><input type="radio" name="${name}" value="${v}" ${val === v ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>
    ${help ? `<small>${help}</small>` : ''}</div>`;

function secretStatus(key) {
  const st = data.secrets[key];
  const pending = draft.secrets[key];
  return pending === null ? pill('sera effacé', 'warn')
    : pending ? pill('à enregistrer', 'warn')
      : st === 'settings' ? pill('configuré', 'ok')
        : st === 'env' ? pill('variable d’environnement', 'ok') : pill('non configuré', '');
}
function secretField(key, test) {
  const st = data.secrets[key];
  const isMail = key === 'thingsEmail';
  return `<div class="fld secret">
    <span>${SECRET_LABELS[key]} ${secretStatus(key)}</span>
    <div class="row">
      <input type="${isMail ? 'email' : 'password'}" data-secret="${key}" value="${esc(draft.secrets[key] ?? '')}" placeholder="${st ? 'Remplacer par une nouvelle valeur' : 'Coller la valeur'}" autocomplete="off" spellcheck="false">
      ${st === 'settings' ? `<button type="button" class="btn" data-act="secret-clear" data-key="${key}">Effacer</button>` : ''}
      ${test ? `<button type="button" class="btn" data-test="${test}">Tester</button>` : ''}
    </div>
    ${test ? `<small class="test-out" data-out="${test}"></small>` : ''}
  </div>`;
}
const okIf = (cond, ok = 'configuré', ko = 'à configurer') => pill(cond ? ok : ko, cond ? 'ok' : 'warn');

// ---------- sections ----------
function secApparence() {
  const g = draft.general;
  const thumb = bgInfo?.raw ? `${bgInfo.raw}&w=320&q=70&fm=jpg&fit=max` : '';
  return card('Accueil', `
      ${field('Prénom', 'name', g.name, { ph: 'facultatif', help: 'Affiché dans « Bonjour … » à l’ouverture.' })}
      ${toggle('Animation d’ouverture', 'intro', g.intro !== false, '« Bonjour » en grand, puis la page se dévoile. Toujours coupée si l’appareil limite les animations.')}`)
  + card('Disposition', `
      ${seg('To do et Avancement (grand écran)', 'layout', [['bottom', 'En bas'], ['top', 'En haut']], g.layout === 'top' ? 'top' : 'bottom',
        'Les boutons « i » et Paramètres passent du côté opposé.')}
      ${seg('Pastille IA (en haut)', 'ai', [['claude', 'Usage Claude'], ['link', 'Lien seul'], ['none', 'Masquée']], g.aiProvider)}
      ${g.aiProvider === 'claude' ? `<p class="fld help">Jauge de ton abonnement (session de 5 h et semaine) ; un clic ouvre une discussion.
        Cookie : ${secretStatus('claudeSessionKey')} <a href="#integrations">dans Intégrations</a>.</p>` : ''}
      ${g.aiProvider === 'link' ? `
        ${field('Nom affiché', 'aiName', g.aiName, { ph: 'ChatGPT' })}
        ${field('Adresse', 'aiUrl', g.aiUrl, { type: 'url', ph: 'https://chatgpt.com/', help: 'Un bouton sans jauge : les autres IA ne publient pas l’usage de leurs abonnements.' })}` : ''}`)
  + card('Fond d’écran', `
      <div class="fld bgrow">
        <div class="thumb" ${thumb ? `style="background-image:url('${esc(thumb)}')"` : ''}></div>
        <div class="k"><b>${esc(bgInfo?.location || bgInfo?.description || (bgInfo?.raw ? 'Photo du moment' : 'Pas de photo'))}</b>
          <small>${bgInfo?.author ? `Photo de ${esc(bgInfo.author)} sur Unsplash · change toutes les heures` : `Clé Unsplash ${data.secrets.unsplashKey ? 'configurée' : 'à configurer'} <a href="#integrations">dans Intégrations</a>`}</small></div>
        <button type="button" class="btn" data-act="bg-next" ${data.secrets.unsplashKey ? '' : 'disabled'}>Autre photo</button>
      </div>
      ${field('Thème des photos', 'unsplashQuery', g.unsplashQuery, { ph: 'landscape, mountains, travel…', help: 'Mots-clés Unsplash, en anglais de préférence.' })}`);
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
    <div class="row end"><button type="button" class="btn" data-act="app-done">OK</button></div>
  </div>`;
}
function secApps() {
  const f = draft.favorites;
  const cats = draft.categories.map((c, ci) => `
    <section class="grp cat-ed">
      <div class="row cat-head">
        <input class="cat-name" data-cat-name="${ci}" value="${esc(c.name)}" placeholder="Nom de la catégorie" aria-label="Nom de la catégorie">
        <button type="button" class="ib" data-act="cat-up" data-ci="${ci}" aria-label="Monter la catégorie" ${ci === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" class="ib" data-act="cat-down" data-ci="${ci}" aria-label="Descendre la catégorie" ${ci === draft.categories.length - 1 ? 'disabled' : ''}>↓</button>
        <button type="button" class="ib del" data-act="cat-del" data-ci="${ci}" aria-label="Supprimer la catégorie">×</button>
      </div>
      <div class="card"><ul class="app-list">${c.apps.map((a, ai) => {
        const open = editing && editing.ci === ci && editing.ai === ai;
        const ic = iconPreview(a.icon);
        return `<li class="${open ? 'open' : ''}">
          <div class="row">
            ${ic ? `<img src="${esc(ic)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">` : '<i class="noic"></i>'}
            <button type="button" class="app-sum" data-act="app-edit" data-ci="${ci}" data-ai="${ai}" aria-expanded="${open}"><b>${esc(a.name || 'Nouvelle app')}</b><small>${esc(a.url || 'adresse à renseigner')}</small></button>
            <button type="button" class="ib" data-act="app-up" data-ci="${ci}" data-ai="${ai}" aria-label="Monter ${esc(a.name)}" ${ai === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="ib" data-act="app-down" data-ci="${ci}" data-ai="${ai}" aria-label="Descendre ${esc(a.name)}" ${ai === c.apps.length - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="ib del" data-act="app-del" data-ci="${ci}" data-ai="${ai}" aria-label="Supprimer ${esc(a.name)}">×</button>
          </div>
          ${open ? appEditor(a, ci, ai) : ''}
        </li>`;
      }).join('')}
        <li class="add"><button type="button" class="btn ghost" data-act="app-add" data-ci="${ci}">+ Ajouter une app</button></li>
      </ul></div>
    </section>`).join('');

  return card('Favoris · 4 apps en haut', `
      ${seg('Choix', 'favmode', [['auto', 'Les plus utilisées'], ['manual', 'Choisies']], f.mode,
        f.mode === 'auto' ? 'Les 4 apps les plus cliquées sur 30 jours ; celles choisies ci-dessous complètent tant qu’il n’y a pas assez de clics.'
          : 'Toujours ces 4 apps, dans cet ordre.')}
      <div class="fav-pick">${[0, 1, 2, 3].map(i => `<label class="fld"><span>${i + 1}</span><select data-fav="${i}">${appOptions(f.apps[i])}</select></label>`).join('')}</div>`)
  + `<h4 class="grp-title">Catégories et apps</h4>
    ${cats || '<p class="help">Aucune app pour l’instant.</p>'}
    <button type="button" class="btn" data-act="cat-add">+ Ajouter une catégorie</button>`;
}

const repoName = r => String(r ?? '').replace(/^https?:\/\/(www\.)?github\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, '');
const projAnalysis = p => projInfo?.projets?.find(x => x.repo.toLowerCase() === repoName(p.repo).toLowerCase());
function projState(p) {
  const a = projAnalysis(p);
  if (!a) return pill('nouveau', '');
  if (a.attente) return a.erreur ? pill('échec', 'warn') : pill('en attente', '');
  return pill(`${a.pourcentage} %`, a.erreur ? 'warn' : 'ok');
}
function projDetail(p) {
  const a = projAnalysis(p);
  if (!a) return '';
  const when = a.analyseLe ? new Date(a.analyseLe).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) : '';
  return `${a.erreur ? `<p class="fld warn-box">Dernière analyse en échec : ${esc(a.erreur)}</p>` : ''}
    ${a.finalite ? `<div class="proj-ana">
      <p><b>Finalité</b> ${esc(a.finalite)}</p>
      ${a.resume ? `<p><b>Où en est-on</b> ${esc(a.resume)}</p>` : ''}
      ${a.prochaine ? `<p><b>Ensuite</b> ${esc(a.prochaine)}</p>` : ''}
      <ul class="jalons">${(a.jalons ?? []).map(j => `<li class="${esc(j.etat)}"><i aria-hidden="true"></i><span>${esc(j.titre)}</span><small title="poids">${j.poids}</small></li>`).join('')}</ul>
      <small>Analysé le ${esc(when)}${a.inchange ? ' · aucun commit depuis, Claude n’a pas relu' : ''}. Rond plein = fait, demi = en cours ; le nombre est le poids du jalon.</small>
    </div>` : ''}`;
}
const saved = p => (data.projects ?? []).some(x => x.repo.toLowerCase() === repoName(p.repo).toLowerCase());
function projRunRow(p) {
  const busy = projInfo?.enCours;
  const mine = busy && projInfo.enCoursRepo?.toLowerCase() === repoName(p.repo).toLowerCase();
  const help = !saved(p) ? 'Enregistre d’abord le projet.'
    : mine ? 'Claude lit le dépôt : de quelques secondes à quelques minutes.'
      : busy ? `Analyse en cours sur ${esc(projInfo.enCoursRepo ?? 'un autre projet')}.`
        : 'Relance l’analyse de ce projet tout de suite, sans attendre l’échéance du matin.';
  return `<div class="fld line proj-run"><span class="k">Avancement<small>${help}</small></span>
    <button type="button" class="btn" data-act="proj-run" data-repo="${esc(repoName(p.repo))}" ${!saved(p) || busy ? 'disabled' : ''}>${mine ? 'Analyse en cours…' : 'Mettre à jour'}</button></div>
    <small class="test-out" data-out="proj-run"></small>`;
}
function secAvancement() {
  const s = data.secrets;
  const list = draft.projects.map((p, i) => {
    const open = projEditing === i;
    const name = p.nom || repoName(p.repo).split('/')[1] || 'Nouveau projet';
    return `<li class="${open ? 'open' : ''}">
      <div class="row">
        <button type="button" class="app-sum" data-act="proj-edit" data-pi="${i}" aria-expanded="${open}"><b>${esc(name)} ${projState(p)}</b><small>${esc(repoName(p.repo) || 'dépôt à renseigner')}</small></button>
        <button type="button" class="ib" data-act="proj-up" data-pi="${i}" aria-label="Monter ${esc(name)}" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" class="ib" data-act="proj-down" data-pi="${i}" aria-label="Descendre ${esc(name)}" ${i === draft.projects.length - 1 ? 'disabled' : ''}>↓</button>
        <button type="button" class="ib del" data-act="proj-del" data-pi="${i}" aria-label="Retirer ${esc(name)}">×</button>
      </div>
      ${open ? `<div class="app-edit">
        <label class="fld"><span>Dépôt GitHub</span><input data-proj="repo" type="url" value="${esc(p.repo)}" placeholder="https://github.com/compte/depot" autocomplete="off" spellcheck="false"></label>
        <label class="fld"><span>Nom affiché</span><input data-proj="nom" value="${esc(p.nom ?? '')}" maxlength="40" placeholder="facultatif : nom du dépôt sinon"></label>
        <label class="fld"><span>Objectif</span><textarea data-proj="objectif" rows="2" maxlength="400" placeholder="facultatif : ce que doit être le projet une fois fini">${esc(p.objectif ?? '')}</textarea>
          <small>Sans objectif, Claude déduit la finalité du README et du code. Avec, il mesure par rapport à ce que tu écris.</small></label>
        ${projDetail(p)}
        ${projRunRow(p)}
        <div class="row end"><button type="button" class="btn" data-act="proj-done">OK</button></div>
      </div>` : ''}
    </li>`;
  }).join('');
  const next = projInfo?.prochaine ? new Date(projInfo.prochaine).toLocaleString('fr-FR', { weekday: 'long', hour: 'numeric', minute: '2-digit' }) : '';
  const hour = projInfo?.prochaine ? `${new Date(projInfo.prochaine).getHours()} h` : '9 h';
  return card('Projets suivis', `
      <ul class="app-list proj-list">${list}
        <li class="add"><button type="button" class="btn ghost" data-act="proj-add" ${draft.projects.length >= 12 ? 'disabled' : ''}>+ Ajouter un projet</button></li>
      </ul>`, pill(`${draft.projects.length} / 12`, ''))
  + `<p class="help grp-note">Chaque jour à ${hour}, Claude lit chaque dépôt, en déduit la finalité et des jalons pondérés, puis vérifie dans le code lesquels sont faits.
      Les jalons restent les mêmes d’un jour à l’autre : le pourcentage ne bouge que si le code avance, et un dépôt sans nouveau commit n’est pas relu.
      Prochaine échéance${next ? ` : ${esc(next)}` : ''} ; pour un projet précis, « Mettre à jour » dans son détail.</p>`
  + card('Accès · GitHub et Claude', `
      ${secretField('githubToken', 'github')}
      <small class="fld help">Dépôts privés : jeton <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">« fine-grained »</a> avec « Contents » en lecture seule sur les dépôts suivis. Inutile pour des dépôts publics.</small>
      ${secretField('claudeOauthToken', 'claudecli')}
      <small class="fld help">Créé avec <code>claude setup-token</code> sur un ordinateur où Claude Code est installé ; l’analyse passe par ton abonnement. Claude n’a que des outils de lecture, sur une copie jetable du dépôt.</small>`,
    okIf(s.claudeOauthToken));
}

function secIntegrations() {
  const g = draft.general, s = data.secrets;
  return card('Fond d’écran · Unsplash', `
      ${secretField('unsplashKey', 'unsplash')}
      <small class="fld help">Clé gratuite sur <a href="https://unsplash.com/oauth/applications" target="_blank" rel="noopener">unsplash.com/oauth/applications</a> (« New Application », puis « Access Key »).</small>`,
    okIf(s.unsplashKey))
  + card('Supervision · Prometheus et Grafana', `
      <div class="fld"><span>Prometheus (graphiques et sondes)</span>
        <div class="row"><input type="url" data-g="prometheusUrl" value="${esc(g.prometheusUrl)}" placeholder="http://192.168.1.20:9090" autocomplete="off"><button type="button" class="btn" data-test="prometheus">Tester</button></div>
        <small class="test-out" data-out="prometheus"></small></div>
      ${field('Grafana (lien des sondes)', 'grafanaUrl', g.grafanaUrl, { type: 'url', ph: 'facultatif' })}
      ${field('Tableau Grafana des sondes (identifiant)', 'grafanaProbeDashboard', g.grafanaProbeDashboard, { ph: 'facultatif' })}`,
    okIf(g.prometheusUrl))
  + card('To do · Things Cloud', `
      ${secretField('thingsEmail')}
      ${secretField('thingsPassword', 'things')}
      <small class="fld help">Things n’a pas d’API officielle : Accueil passe par Things Cloud avec ton compte.</small>
      ${field('Zone Things affichée', 'thingsArea', g.thingsArea, { ph: 'vide = Aujourd’hui' })}
      ${field('Lien du titre « To do »', 'todoUrl', g.todoUrl, { ph: 'facultatif (things:///… ou https://…)' })}`,
    okIf(s.thingsEmail && s.thingsPassword))
  + card('Usage Claude', `
      ${secretField('claudeSessionKey', 'claude')}
      <small class="fld help">Sert à la jauge de la pastille IA (${g.aiProvider === 'claude' ? 'active' : `inutilisé : pastille réglée sur « ${g.aiProvider === 'link' ? 'Lien seul' : 'Masquée'} » dans <a href="#apparence">Apparence</a>`}).
        Le cookie donne accès à tout le compte claude.ai : ne le mets que sur un serveur à toi.</small>`,
    g.aiProvider === 'claude' ? okIf(s.claudeSessionKey) : pill('inutilisé', ''));
}

function secSecurite() {
  const pw = data.auth === 'open' ? `
    <p class="fld warn-box">Paramètres sans mot de passe : n’importe qui sur ton réseau peut modifier les clés et les apps.</p>
    <form class="fld pw-form" id="setPwOn" autocomplete="on">
      <input type="text" name="username" value="accueil" autocomplete="username" hidden>
      <label class="fld0"><span>Nouveau mot de passe (10 caractères au moins)</span><input type="password" name="next" autocomplete="new-password" minlength="10" required></label>
      <div class="row"><button class="btn" type="submit">Activer le mot de passe</button></div>
      <small class="test-out" data-out="pw"></small>
    </form>` : `
    <form class="fld pw-form" id="setPw" autocomplete="on">
      <input type="text" name="username" value="accueil" autocomplete="username" hidden>
      <label class="fld0"><span>Mot de passe actuel</span><input type="password" name="cur" autocomplete="current-password"></label>
      <label class="fld0"><span>Nouveau (10 caractères au moins)</span><input type="password" name="next" autocomplete="new-password" minlength="10"></label>
      <div class="row"><button class="btn" type="submit">Changer le mot de passe</button>
        <button class="btn ghost danger" type="button" data-act="pw-off">Désactiver</button></div>
      <small>Changer ferme les autres sessions. Pour désactiver, saisis d’abord le mot de passe actuel.</small>
      <small class="test-out" data-out="pw"></small>
    </form>`;
  const secretRows = Object.keys(SECRET_LABELS).map(k => `
    <div class="fld line"><span class="k">${SECRET_LABELS[k]}</span>${secretStatus(k)}</div>`).join('');
  return card('Mot de passe des paramètres', pw, data.auth === 'open' ? pill('désactivé', 'warn') : pill('actif', 'ok'))
  + (data.auth === 'open' ? '' : card('Session', `
      <div class="fld line"><span class="k">Cet appareil<small>Session de 12 h, fermée au redémarrage du serveur.</small></span>
        <button type="button" class="btn" data-act="logout">Se déconnecter</button></div>`))
  + card('Secrets enregistrés', `${secretRows}
      <small class="fld help">Jamais renvoyés au navigateur : seul leur état s’affiche. Une valeur effacée ici reprend la variable d’environnement du serveur, si elle existe. Pour les changer : <a href="#integrations">Intégrations</a>.</small>`)
  + card('Protections', `
      <div class="fld line"><span class="k">Tentatives de connexion</span><b class="pill">5 échecs = 15 min de blocage</b></div>
      <div class="fld line"><span class="k">Stockage du mot de passe</span><b class="pill">scrypt</b></div>
      <div class="fld line"><span class="k">Mot de passe oublié<small>Supprimer <code>data/auth.json</code> sur le serveur, puis redémarrer.</small></span></div>`);
}

function secAvance() {
  const a = data.advanced;
  return card('Réglages du fichier de config', `
      <div class="fld line"><span class="k">Nœuds du graphique CPU</span><b class="pill">${a.nodes}</b></div>
      <div class="fld line"><span class="k">Lignes de la frise des services</span><b class="pill">${a.statusRows}</b></div>
      <div class="fld line"><span class="k">Fichier<small><code>${esc(a.configFile)}</code></small></span></div>
      <small class="fld help">Ces réglages (<code>nodes</code>, <code>statusRows</code>, <code>probeNames</code>) se modifient dans le fichier, puis redémarrage du conteneur.</small>`);
}

const RENDER = { apparence: secApparence, apps: secApps, avancement: secAvancement, integrations: secIntegrations, securite: secSecurite, avance: secAvance };

function render({ keepScroll = true } = {}) {
  renderHeader();
  if (!data) return;
  renderNav();
  const cur = current();
  const y = scrollY;
  body.innerHTML = cur ? `<h2 class="sec-title">${SECTIONS.find(s => s.id === cur).title}</h2>${RENDER[cur]()}` : '';
  if (keepScroll) scrollTo(0, y);
  refreshBar();
}

// ---------- connexion ----------
function viewAuth(configured, error = '') {
  data = null; draft = null;
  root.classList.add('pp-auth');
  root.classList.remove('pp-menu');
  $('ppBar').hidden = true;
  nav.innerHTML = '';
  renderHeader();
  body.innerHTML = configured ? `
    <form class="set-auth card" id="setLogin" autocomplete="on">
      <h2 class="sec-title">Connexion</h2>
      <p>Entre le mot de passe des paramètres.</p>
      <input type="text" name="username" value="accueil" autocomplete="username" hidden>
      <label class="fld0"><span>Mot de passe</span><input type="password" name="pw" autocomplete="current-password" required></label>
      <p class="set-err" role="alert">${esc(error)}</p>
      <button class="btn primary" type="submit">Se connecter</button>
    </form>` : `
    <form class="set-auth card" id="setSetup" autocomplete="on">
      <h2 class="sec-title">Premier passage</h2>
      <p>Choisis le mot de passe qui protégera les paramètres (10 caractères au moins).
      Toute personne qui l’a peut changer les clés et les apps.</p>
      <input type="text" name="username" value="accueil" autocomplete="username" hidden>
      <label class="fld0"><span>Nouveau mot de passe</span><input type="password" name="pw" autocomplete="new-password" minlength="10" required></label>
      <label class="fld0"><span>Confirmation</span><input type="password" name="pw2" autocomplete="new-password" minlength="10" required></label>
      <p class="set-err" role="alert">${esc(error)}</p>
      <button class="btn primary" type="submit">Créer le mot de passe</button>
      <p class="help" style="margin-top:18px">Seul sur ton réseau ? Tu peux t’en passer : n’importe qui sur le réseau pourra alors modifier les paramètres. Réactivable à tout moment dans Sécurité.</p>
      <button class="btn ghost" type="button" data-act="setup-open">Continuer sans mot de passe</button>
    </form>`;
  body.querySelector('input[type=password]').focus();
}

async function load() {
  try {
    const st = await api('/api/settings/status');
    if (!st.configured || !st.loggedIn) return viewAuth(st.configured);
    data = await api('/api/settings');
    resetDraft();
    root.classList.remove('pp-auth');
    $('ppBar').hidden = false;
    render({ keepScroll: false });
  } catch (e) {
    body.innerHTML = `<p class="set-err">${esc(e.message)}</p>`;
  } finally {
    root.classList.remove('pp-loading');
  }
}

// ---------- fond : la photo du moment, floutée derrière la page ----------
async function loadBg() {
  try {
    const r = await fetch('/api/background');
    bgInfo = r.ok ? await r.json() : null;
  } catch { bgInfo = null; }
  if (bgInfo?.raw) {
    const bg = $('bg');
    if (bgInfo.color) bg.style.backgroundColor = bgInfo.color;
    bg.style.backgroundImage = `url("${bgInfo.raw}&w=1280&q=60&fm=jpg&fit=max")`;
  }
  if (data && current() === 'apparence') render();
}

async function loadProjInfo() {
  try { projInfo = await api('/api/projects'); } catch { projInfo = null; }
  if (data && current() === 'avancement') render();
  if (projInfo?.enCours) { clearTimeout(projPoll); projPoll = setTimeout(loadProjInfo, 3000); }
}
let projPoll = null;
async function runProject(b) {
  b.disabled = true; b.textContent = 'Analyse en cours…';
  try {
    await api('/api/settings/projects/analyse', { repo: b.dataset.repo });
    await loadProjInfo(); // suit l'analyse toutes les 3 s jusqu'à la fin
  } catch (err) {
    if (err.status === 401) return viewAuth(true, 'Session expirée : reconnecte-toi.');
    b.disabled = false; b.textContent = 'Mettre à jour';
    const o = body.querySelector('[data-out=proj-run]');
    if (o) { o.textContent = err.message; o.className = 'test-out bad'; }
  }
}

addEventListener('hashchange', () => { editing = null; projEditing = null; render({ keepScroll: false }); body.focus({ preventScroll: true }); });
mobile.addEventListener('change', () => render());
$('ppBack').addEventListener('click', e => {
  if ($('ppBack').getAttribute('href') === '#') { e.preventDefault(); history.pushState(null, '', location.pathname); render({ keepScroll: false }); }
});
addEventListener('beforeunload', e => { if (changes()) e.preventDefault(); });

// ---------- formulaires (connexion, mot de passe) ----------
body.addEventListener('submit', async e => {
  const f = e.target;
  e.preventDefault();
  const btn = f.querySelector('button[type=submit]');
  btn.disabled = true;
  try {
    if (f.id === 'setSetup') {
      if (f.pw.value !== f.pw2.value) throw new Error('les deux mots de passe diffèrent');
      await api('/api/settings/setup', { password: f.pw.value });
      return load();
    }
    if (f.id === 'setLogin') {
      await api('/api/settings/login', { password: f.pw.value });
      return load();
    }
    if (f.id === 'setPwOn') {
      await api('/api/settings/password-on', { next: f.next.value });
      await reloadKeepingDraft();
      body.querySelector('[data-out=pw]')?.replaceChildren('Mot de passe activé.');
      return;
    }
    if (f.id === 'setPw') {
      await api('/api/settings/password', { current: f.cur.value, next: f.next.value });
      f.reset();
      const o = body.querySelector('[data-out=pw]');
      o.textContent = 'Mot de passe changé, les autres sessions sont fermées.'; o.className = 'test-out good';
    }
  } catch (err) {
    const out = f.querySelector('.set-err') ?? body.querySelector('[data-out=pw]');
    if (out) { out.textContent = err.message; out.classList.add('bad'); }
  } finally {
    btn.disabled = false;
  }
});

/** Relit l'état serveur (mode du mot de passe) sans perdre les modifications en cours. */
async function reloadKeepingDraft() {
  const keep = changes() ? draft : null;
  data = await api('/api/settings');
  if (keep) draft = keep; else resetDraft();
  render();
}

// ---------- saisie ----------
body.addEventListener('input', e => {
  const t = e.target;
  if (!draft || t.closest('form')) return;
  if (t.dataset.g) draft.general[t.dataset.g] = t.value;
  else if (t.dataset.gb) draft.general[t.dataset.gb] = t.checked;
  else if (t.dataset.secret) {
    if (t.value.trim()) draft.secrets[t.dataset.secret] = t.value.trim();
    else delete draft.secrets[t.dataset.secret];
  } else if (t.dataset.catName) draft.categories[+t.dataset.catName].name = t.value;
  else if (t.dataset.proj && projEditing !== null) {
    const p = draft.projects[projEditing];
    const k = t.dataset.proj;
    if (k === 'repo') p.repo = t.value.trim(); else if (t.value.trim()) p[k] = t.value; else delete p[k];
    const sum = body.querySelector('li.open .app-sum');
    if (sum && k !== 'objectif') sum.innerHTML = `<b>${esc(p.nom || repoName(p.repo).split('/')[1] || 'Nouveau projet')} ${projState(p)}</b><small>${esc(repoName(p.repo) || 'dépôt à renseigner')}</small>`;
  }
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
      return render();
    } else {
      a[k] = t.value;
      if (k === 'name' || k === 'url') {
        const sum = body.querySelector('li.open .app-sum');
        if (sum) sum.innerHTML = `<b>${esc(a.name || 'Nouvelle app')}</b><small>${esc(a.url || 'adresse à renseigner')}</small>`;
      }
    }
  } else if (t.name === 'favmode') { draft.favorites.mode = t.value; return render(); }
  else if (t.name === 'layout') draft.general.layout = t.value;
  else if (t.name === 'ai') { draft.general.aiProvider = t.value; return render(); }
  else if (t.dataset.fav) draft.favorites.apps = [0, 1, 2, 3].map(i => body.querySelector(`[data-fav="${i}"]`).value);
  else return;
  refreshBar();
  renderNav();
});

// ---------- actions ----------
const swap = (arr, i, j) => { [arr[i], arr[j]] = [arr[j], arr[i]]; };
body.addEventListener('click', async e => {
  const b = e.target.closest('button[data-act], button[data-test]');
  if (!b) return;
  if (b.dataset.act === 'setup-open') {
    if (!confirm('Sans mot de passe, n’importe qui sur ton réseau pourra modifier les paramètres. Continuer ?')) return;
    try { await api('/api/settings/setup', { open: true }); return load(); }
    catch (err) { const o = body.querySelector('.set-err'); if (o) o.textContent = err.message; return; }
  }
  if (!draft) return;
  if (b.dataset.test) return test(b);
  const ci = +b.dataset.ci, ai = +b.dataset.ai, pi = +b.dataset.pi;
  const projs = draft.projects;
  const cats = draft.categories;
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
    case 'app-edit': editing = editing && editing.ci === ci && editing.ai === ai ? null : { ci, ai }; break;
    case 'app-done': editing = null; break;
    case 'app-up': swap(cats[ci].apps, ai, ai - 1); editing = null; break;
    case 'app-down': swap(cats[ci].apps, ai, ai + 1); editing = null; break;
    case 'app-del':
      if (!confirm(`Supprimer « ${cats[ci].apps[ai].name || 'cette app'} » ?`)) return;
      cats[ci].apps.splice(ai, 1); editing = null; break;
    case 'proj-add': projs.push({ repo: '' }); projEditing = projs.length - 1; break;
    case 'proj-edit': projEditing = projEditing === pi ? null : pi; break;
    case 'proj-done': projEditing = null; break;
    case 'proj-run': return runProject(b);
    case 'proj-up': swap(projs, pi, pi - 1); projEditing = null; break;
    case 'proj-down': swap(projs, pi, pi + 1); projEditing = null; break;
    case 'proj-del':
      if (!confirm(`Retirer « ${projs[pi].nom || repoName(projs[pi].repo) || 'ce projet'} » de l’avancement ?`)) return;
      projs.splice(pi, 1); projEditing = null; break;
    case 'secret-clear': draft.secrets[b.dataset.key] = null; break;
    case 'bg-next': return nextBg(b);
    case 'pw-off': {
      const cur = body.querySelector('#setPw [name=cur]');
      const out = body.querySelector('[data-out=pw]');
      if (!cur.value) { out.textContent = 'Saisis le mot de passe actuel pour le désactiver.'; out.className = 'test-out bad'; cur.focus(); return; }
      if (!confirm('Désactiver le mot de passe ? N’importe qui sur ton réseau pourra modifier les paramètres.')) return;
      try {
        await api('/api/settings/password-off', { current: cur.value });
        await reloadKeepingDraft();
      } catch (err) { out.textContent = err.message; out.className = 'test-out bad'; }
      return;
    }
    case 'logout':
      if (changes() && !confirm('Se déconnecter sans enregistrer ?')) return;
      await api('/api/settings/logout', {}).catch(() => {});
      return viewAuth(true);
    default: return;
  }
  render();
});

async function nextBg(b) {
  b.disabled = true; b.textContent = 'Chargement…';
  try {
    const r = await fetch('/api/background/next', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Accueil': '1' }, body: '{}' });
    if (!r.ok) throw new Error(r.status);
    await loadBg();
  } catch {
    b.textContent = 'Réessaie dans un instant';
    setTimeout(() => { b.disabled = false; b.textContent = 'Autre photo'; }, 3000);
  }
}

async function test(b) {
  const out = body.querySelector(`[data-out="${b.dataset.test}"]`);
  if (changes()) { out.textContent = 'Enregistre d’abord : le test utilise les valeurs enregistrées.'; out.className = 'test-out bad'; return; }
  b.disabled = true; out.textContent = 'Test en cours…'; out.className = 'test-out';
  try {
    const r = await api('/api/settings/test', { what: b.dataset.test });
    out.textContent = r.message; out.className = `test-out ${r.ok ? 'good' : 'bad'}`;
  } catch (err) { out.textContent = err.message; out.className = 'test-out bad'; }
  b.disabled = false;
}

// ---------- barre du bas ----------
$('setCancel').addEventListener('click', () => { resetDraft(); render(); });
$('setSave').addEventListener('click', async () => {
  const b = $('setSave');
  b.disabled = true; refreshBar('Enregistrement…');
  const bgChanged = draft.general.unsplashQuery !== data.general.unsplashQuery || 'unsplashKey' in draft.secrets;
  try {
    // les id des nouvelles apps sont tirés du nom côté serveur ; les favoris « — » sont retirés
    data = await api('/api/settings', {
      general: draft.general,
      categories: draft.categories,
      projects: draft.projects.filter(p => p.repo.trim()),
      favorites: { mode: draft.favorites.mode, apps: draft.favorites.apps.filter(Boolean) },
      secrets: draft.secrets,
    });
    resetDraft();
    render();
    refreshBar('Enregistré', 'good');
    loadProjInfo();
    if (bgChanged) fetch('/api/background/next', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Accueil': '1' }, body: '{}' })
      .then(loadBg).catch(() => {});
  } catch (err) {
    if (err.status === 401) return viewAuth(true, 'Session expirée : reconnecte-toi (tes modifications sont perdues).');
    refreshBar(err.message, 'bad');
    b.disabled = false;
  }
});

load();
loadBg();
loadProjInfo();
