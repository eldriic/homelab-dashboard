// Accueil — page d'accueil auto-hébergée. Node ≥ 22, une seule dépendance (SDK Things Cloud).
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  addClick, topFavorites, statusCells, probeList, alignedRange, iconUrl, withUtm, hourKey, claudeUsage,
} from './lib.js';
import { createThings, HttpError } from './things.js';
import { createProjects, validateProjects, ProjectError } from './projets.js';
import {
  SettingsError, effectiveConfig, secretValue, secretStatus, validateGeneral, validateCategories,
  validateFavorites, validateSecret, hashPassword, verifyPassword, checkNewPassword, createGuard, readCookie,
} from './settings.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3000);
let claudeOrg = process.env.CLAUDE_ORG_ID ?? '';
const DATA = process.env.DATA_DIR ?? path.join(ROOT, 'data');
const CONFIG_FILE = process.env.CONFIG_FILE ?? path.join(ROOT, 'config', 'accueil.json');
const PUBLIC = path.join(ROOT, 'public');

const log = (...a) => console.log(new Date().toISOString(), ...a);

// ---------- fichiers ----------
async function readJson(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') log('lecture', file, e.message); return fallback; }
}
async function writeJson(file, data, mode = 0o644) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), { mode });
  await fs.chmod(tmp, mode);
  await fs.rename(tmp, file);
}

// ---------- configuration : fichier (facultatif) + réglages de la page ----------
const SETTINGS_FILE = path.join(DATA, 'settings.json');
const AUTH_FILE = path.join(DATA, 'auth.json');
const fileConfig = await readJson(CONFIG_FILE, {});
let stored = await readJson(SETTINGS_FILE, {});
let config = effectiveConfig(fileConfig, stored);
const allApps = () => config.categories.flatMap(c => c.apps);
const secret = key => secretValue(stored, key);
const promUrl = () => config.prometheusUrl;

// ---------- Things (To do) ----------
const THINGS_STATE = path.join(DATA, 'things-state.json');
const makeThings = () => createThings({
  email: secret('thingsEmail'), password: secret('thingsPassword'),
  file: THINGS_STATE, timeZone: process.env.TZ || 'Europe/Paris',
  area: config.thingsArea || null,
  readJson, writeJson, log,
});
let things = makeThings();

// ---------- avancement des projets (analyse quotidienne par Claude) ----------
const projects = createProjects({
  dataDir: DATA, getList: () => config.projects, getSecret: secret,
  readJson, writeJson, log, hour: Number(process.env.PROJETS_HEURE ?? 9),
});

// ---------- usage Claude (endpoint web de claude.ai, non officiel) ----------
// Cache 2 min ; en cas d'erreur on garde la dernière valeur. Cookie refusé = on arrête
// d'appeler pendant 1 h (inutile de marteler avec un cookie expiré).
let claude = { at: 0, data: null, erreur: null, pauseUntil: 0 };
async function claudeGet(pathname) {
  const r = await fetch(`https://claude.ai${pathname}`, {
    headers: {
      Cookie: `sessionKey=${secret('claudeSessionKey')}`,
      Accept: 'application/json',
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
    },
    redirect: 'manual',
    signal: AbortSignal.timeout(8000),
  });
  if (r.status === 401 || r.status === 403) {
    const cf = r.headers.get('cf-mitigated') || (r.headers.get('content-type') ?? '').includes('html');
    throw Object.assign(new Error(cf ? `bloqué par Cloudflare (HTTP ${r.status})` : 'cookie claude.ai refusé ou expiré'), { auth: !cf });
  }
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
async function claudePayload() {
  if (!secret('claudeSessionKey')) return { actif: false };
  const now = Date.now();
  if (now - claude.at > 120_000 && now > claude.pauseUntil) {
    claude.at = now;
    try {
      if (!claudeOrg) {
        const orgs = await claudeGet('/api/organizations');
        const org = orgs.find(o => (o.capabilities ?? []).includes('chat')) ?? orgs[0];
        if (!org?.uuid) throw new Error('aucune organisation claude.ai');
        claudeOrg = org.uuid;
      }
      claude.data = claudeUsage(await claudeGet(`/api/organizations/${encodeURIComponent(claudeOrg)}/usage`));
      claude.erreur = null;
    } catch (e) {
      claude.erreur = e.message;
      if (e.auth) claude.pauseUntil = now + 3600e3;
      log('claude : usage', e.message);
    }
  }
  return { actif: true, ...(claude.data ?? {}), erreur: claude.erreur };
}

// ---------- état des apps (ping toutes les 60 s) ----------
const appStatus = new Map(); // id -> { up, ms, at }

function probe(url, timeout = 4000) {
  return new Promise(resolve => {
    let u;
    try { u = new URL(url); } catch { return resolve({ up: false }); }
    const mod = u.protocol === 'https:' ? https : http;
    const t0 = Date.now();
    // Certificats auto-signés / CA locale acceptés : on teste la disponibilité, pas le TLS.
    const req = mod.request(u, { method: 'GET', timeout, rejectUnauthorized: false }, res => {
      res.resume();
      resolve({ up: res.statusCode < 500, ms: Date.now() - t0 });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', () => resolve({ up: false }));
    req.end();
  });
}

async function refreshStatus() {
  await Promise.all(allApps().map(async a => {
    if (a.check === false) return;
    const r = await probe(a.check || a.url);
    appStatus.set(a.id, { ...r, at: Date.now() });
  }));
}

// ---------- Prometheus ----------
async function prom(pathname, params) {
  if (!promUrl()) throw new HttpError(404, 'Prometheus non configuré');
  const url = `${promUrl()}${pathname}?${new URLSearchParams(params)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  const body = await res.json();
  if (body.status !== 'success') throw new Error(body.error ?? `Prometheus ${res.status}`);
  return body.data.result;
}

let healthCache = { at: 0, data: null };
async function health() {
  if (!promUrl()) return { disabled: true };
  if (healthCache.data && Date.now() - healthCache.at < 55_000) return healthCache.data;
  const now = Date.now() / 1000;

  // Graphique 1 : CPU des nœuds, 24 h, pas de 15 min
  const cpuRange = alignedRange(now, 900, 97);
  const nodeRe = config.nodes.map(n => n.instance).join('|');
  const cpuRes = await prom('/api/v1/query_range', {
    query: `100 * (1 - avg by (instance) (rate(node_cpu_seconds_total{mode="idle",instance=~"${nodeRe}"}[5m])))`,
    start: cpuRange.start, end: cpuRange.end, step: cpuRange.step,
  });
  const nodes = config.nodes.map(n => {
    const s = cpuRes.find(r => r.metric.instance === n.instance);
    const byTs = new Map((s?.values ?? []).map(([t, v]) => [Math.round(t), Number(v)]));
    const points = [];
    for (let t = cpuRange.start; t <= cpuRange.end; t += cpuRange.step) points.push(byTs.get(t) ?? null);
    const last = [...points].reverse().find(v => v !== null) ?? null;
    return { ...n, points, last };
  });

  // Graphique 2 : frise des sondes, 24 h en 48 cases de 30 min
  const CELLS = 48, STEP = 1800;
  const stRange = alignedRange(now, STEP, CELLS);
  const rows = await Promise.all(config.statusRows.map(async row => {
    const res = await prom('/api/v1/query_range', {
      query: `min(avg_over_time(probe_success{instance=~\`${row.instance}\`}[30m]))`,
      start: stRange.start, end: stRange.end, step: STEP,
    });
    return { name: row.name, cells: statusCells(res[0]?.values ?? [], stRange.start, STEP, CELLS) };
  }));

  const [upRes, totalRes, downRes, nowRes, durRes, histRes] = await Promise.all([
    prom('/api/v1/query', { query: 'count(probe_success == 1)' }),
    prom('/api/v1/query', { query: 'count(probe_success)' }),
    prom('/api/v1/query', { query: 'probe_success == 0' }),
    prom('/api/v1/query', { query: 'probe_success' }),
    prom('/api/v1/query', { query: 'probe_duration_seconds' }),
    prom('/api/v1/query_range', {
      query: 'min by (instance) (avg_over_time(probe_success[30m]))',
      start: stRange.start, end: stRange.end, step: STEP,
    }),
  ]);
  // Détail des sondes (pop-up) : une ligne par cible, rangée dans le groupe de la frise
  const list = probeList(nowRes, durRes, histRes, config, s => statusCells(s, stRange.start, STEP, CELLS));
  const data = {
    nodes,
    rows,
    probes: {
      up: Number(upRes[0]?.value[1] ?? 0),
      total: Number(totalRes[0]?.value[1] ?? 0),
      down: downRes.map(r => r.metric.instance),
      list,
    },
    at: Date.now(),
  };
  healthCache = { at: Date.now(), data };
  return data;
}

// ---------- fond d'écran Unsplash (une photo par heure) ----------
// Deux caches : la photo normale et la photo sombre. Couper « Fonds sombres » rend la photo normale du créneau telle quelle.
const BG_FILES = { light: path.join(DATA, 'background.json'), dark: path.join(DATA, 'background-dark.json') };
let bgPending = null;
let bgPendingMode = null;
let bgForcedAt = 0;
const BG_FORCE_GAP = 15_000; // bouton « autre photo » : l'API Unsplash en démo plafonne à 50 requêtes/h

async function unsplash(key, endpoint, params) {
  const q = new URLSearchParams({
    query: config.unsplashQuery ?? 'landscape', orientation: 'landscape', content_filter: 'high', ...params,
  });
  const res = await fetch(`https://api.unsplash.com/${endpoint}?${q}`, {
    headers: { Authorization: `Client-ID ${key}`, 'Accept-Version': 'v1' },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Unsplash ${res.status}`);
  return res.json();
}
// photos/random ignore le filtre de couleur : en mode sombre, recherche filtrée sur « black », photo tirée au hasard
async function unsplashDark(key, current) {
  let r = await unsplash(key, 'search/photos', { color: 'black', per_page: '30', page: String(1 + Math.floor(Math.random() * 3)) });
  if (!r.results?.length) r = await unsplash(key, 'search/photos', { color: 'black', per_page: '30' });
  const pool = (r.results ?? []).filter(p => p.urls?.raw !== current);
  if (!pool.length) throw new Error('aucune photo sombre pour ce thème');
  return pool[Math.floor(Math.random() * pool.length)];
}

async function background(force = false) {
  const mode = config.darkBg ? 'dark' : 'light';
  const BG_FILE = BG_FILES[mode];
  if (bgPending && bgPendingMode !== mode) await bgPending.catch(() => {});
  const cached = await readJson(BG_FILE, null);
  const UNSPLASH_KEY = secret('unsplashKey');
  if (!UNSPLASH_KEY) return cached;
  if (force) {
    if (Date.now() - bgForcedAt < BG_FORCE_GAP) return cached;
    bgForcedAt = Date.now();
  } else if (cached?.slot === hourKey()) return cached;
  if (bgPending) return bgPending;
  bgPendingMode = mode;
  bgPending = (async () => {
    try {
      const p = mode === 'dark' ? await unsplashDark(UNSPLASH_KEY, cached?.raw) : await unsplash(UNSPLASH_KEY, 'photos/random', {});
      // Règle de l'API : signaler l'utilisation de la photo
      fetch(p.links.download_location, { headers: { Authorization: `Client-ID ${UNSPLASH_KEY}` } }).catch(() => {});
      const bg = {
        slot: hourKey(),
        mode,
        raw: p.urls.raw,
        color: p.color,
        blurHash: p.blur_hash,
        description: p.alt_description ?? p.description ?? '',
        location: p.location?.name ?? '',
        author: p.user?.name ?? '',
        authorUrl: withUtm(p.user?.links?.html),
        photoUrl: withUtm(p.links?.html),
        unsplashUrl: withUtm('https://unsplash.com/'),
      };
      await writeJson(BG_FILE, bg);
      log('fond : nouvelle photo de', bg.author);
      return bg;
    } catch (e) {
      log('fond :', e.message);
      return cached; // on garde l'image précédente plutôt qu'un écran vide
    } finally {
      bgPending = null;
    }
  })();
  return bgPending;
}

// ---------- clics / favoris ----------
const CLICKS_FILE = path.join(DATA, 'clicks.json');
let clicks = await readJson(CLICKS_FILE, {});
let clickWrite = Promise.resolve();

function appsPayload() {
  const ids = allApps().map(a => a.id);
  const { mode, apps: chosen } = config.favorites;
  const fav = mode === 'manual'
    ? chosen.filter(id => ids.includes(id))
    : topFavorites(clicks, ids, chosen.length ? chosen : ids.slice(0, 4)); // nouvelle install : les 4 premières apps
  const view = a => ({
    id: a.id, name: a.name, short: a.short ?? a.name, sub: a.sub ?? '', url: a.url,
    icon: localIcon(a) ? `/icon/${encodeURIComponent(a.id)}` : iconUrl(a.icon), status: a.check === false ? null : (appStatus.get(a.id)?.up ?? null),
  });
  return {
    favorites: fav.map(id => view(allApps().find(a => a.id === id))),
    categories: config.categories.map(c => ({ name: c.name, apps: c.apps.map(view) })),
    todoUrl: config.todoUrl || null,
  };
}

// ---------- icônes hébergées sur le LAN, relayées par le serveur ----------
// Le navigateur bloque une page servie par une IP du LAN qui charge une autre IP
// du LAN (accès réseau local), et le ferait aussi en HTTPS (contenu mixte).
const localIcon = a => /^http:\/\//.test(a.icon ?? '');
const iconCache = new Map(); // id -> { at, type, body }

function fetchBuffer(url, max = 1_000_000) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const mod = u.protocol === 'https:' ? https : http;
    const req = mod.get(u, { timeout: 5000, rejectUnauthorized: false }, res => {
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`icône ${res.statusCode}`)); }
      const chunks = []; let n = 0;
      res.on('data', c => { n += c.length; if (n > max) req.destroy(new Error('icône trop grosse')); else chunks.push(c); });
      res.on('end', () => resolve({ type: res.headers['content-type'] ?? 'image/png', body: Buffer.concat(chunks) }));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

async function serveIcon(res, id) {
  const app = allApps().find(a => a.id === id);
  if (!app || !localIcon(app)) return send(res, 404, { error: 'icône inconnue' });
  let c = iconCache.get(id);
  if (!c || Date.now() - c.at > 864e5) {
    c = { at: Date.now(), ...(await fetchBuffer(app.icon)) };
    iconCache.set(id, c);
  }
  send(res, 200, c.body, c.type, { 'Cache-Control': 'public, max-age=86400' });
}

// ---------- HTTP ----------
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
};

function send(res, code, body, type = 'application/json; charset=utf-8', extra = {}) {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', ...extra });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

async function readBody(req, max = 4096) {
  let s = '';
  for await (const chunk of req) { s += chunk; if (s.length > max) throw new Error('trop gros'); }
  return s;
}

// Écritures : JSON + en-tête maison obligatoires. Une page d'un autre site ne peut pas
// les envoyer sans pré-vol CORS, auquel ce serveur ne répond jamais (anti-CSRF sur le LAN).
async function jsonBody(req, max = 4096) {
  if (req.headers['x-accueil'] !== '1' || !/^application\/json\b/.test(req.headers['content-type'] ?? '')) {
    throw new HttpError(403, 'requête refusée');
  }
  let raw;
  try { raw = await readBody(req, max); } catch { throw new HttpError(413, 'requête trop grosse'); }
  try { return JSON.parse(raw) ?? {}; } catch { throw new HttpError(400, 'JSON invalide'); }
}

// ---------- paramètres (roue crantée) ----------
// Mot de passe créé au premier passage dans les paramètres ; session = cookie HttpOnly,
// SameSite=Strict, limité à /api/settings. 5 échecs par IP = 15 min de blocage.
const COOKIE = 'accueil_admin';
const guard = createGuard();
const clientIp = req => req.socket.remoteAddress ?? '?';
const tokenOf = req => readCookie(req.headers.cookie, COOKIE);
const isHttps = req => req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
const sessionCookie = (req, token, maxAge) =>
  `${COOKIE}=${token}; Path=/api/settings; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${isHttps(req) ? '; Secure' : ''}`;
// auth.json : { hash } = protégé ; { disabled: true } = sans mot de passe (choix explicite) ; absent = à configurer
let auth = await readJson(AUTH_FILE, null);
const authHash = async () => auth?.hash ?? null;
const authOpen = () => auth?.disabled === true && !auth?.hash;
async function setAuth(next) { await writeJson(AUTH_FILE, { ...next, at: new Date().toISOString() }, 0o600); auth = next; }

function requireAdmin(req) {
  if (authOpen()) return;
  if (!guard.valid(tokenOf(req))) throw new HttpError(401, 'connexion requise');
}
async function login(req, password) {
  const ip = clientIp(req);
  if (guard.locked(ip)) throw new HttpError(429, 'trop de tentatives, réessaie dans 15 minutes');
  const hash = await authHash();
  if (!hash) throw new HttpError(409, authOpen() ? 'paramètres sans mot de passe' : 'aucun mot de passe défini');
  if (typeof password !== 'string' || !(await verifyPassword(password, hash))) {
    guard.failed(ip);
    log('paramètres : mot de passe refusé depuis', ip);
    throw new HttpError(401, 'mot de passe incorrect');
  }
  guard.succeeded(ip);
  return guard.open();
}

function settingsView() {
  return {
    general: config.general,
    favorites: config.favorites,
    categories: config.categories,
    projects: config.projects,
    secrets: secretStatus(stored),
    auth: authOpen() ? 'open' : 'password',
    advanced: { nodes: config.nodes.length, statusRows: config.statusRows.length, configFile: CONFIG_FILE },
  };
}

async function saveSettings(body) {
  const next = structuredClone(stored);
  const before = { email: secret('thingsEmail'), password: secret('thingsPassword'), area: config.thingsArea, claude: secret('claudeSessionKey') };
  if (body.general !== undefined) next.general = validateGeneral(body.general);
  if (body.categories !== undefined) next.categories = validateCategories(body.categories);
  if (body.projects !== undefined) next.projects = validateProjects(body.projects);
  const ids = (next.categories ?? config.categories).flatMap(c => c.apps.map(a => a.id));
  if (body.favorites !== undefined) next.favorites = validateFavorites(body.favorites, ids);
  else if (next.favorites) next.favorites = { ...next.favorites, apps: next.favorites.apps.filter(id => ids.includes(id)) };
  if (body.secrets !== undefined) {
    if (!body.secrets || typeof body.secrets !== 'object') throw new SettingsError('secrets : objet attendu');
    next.secrets ??= {};
    for (const [k, v] of Object.entries(body.secrets)) {
      const val = validateSecret(k, v);
      if (val === null) delete next.secrets[k]; else next.secrets[k] = val;
    }
  }
  await writeJson(SETTINGS_FILE, next, 0o600);
  stored = next;
  config = effectiveConfig(fileConfig, stored);
  healthCache = { at: 0, data: null };
  if (secret('claudeSessionKey') !== before.claude) { claudeOrg = process.env.CLAUDE_ORG_ID ?? ''; claude = { at: 0, data: null, erreur: null, pauseUntil: 0 }; }
  if (secret('thingsEmail') !== before.email) await fs.rm(THINGS_STATE, { force: true }); // l'état appartient à l'ancien compte
  if (secret('thingsEmail') !== before.email || secret('thingsPassword') !== before.password || config.thingsArea !== before.area) things = makeThings();
  refreshStatus().catch(() => {});
  log('paramètres : enregistrés', Object.keys(body).join(', '));
  return settingsView();
}

// Tests des intégrations avec les valeurs enregistrées (rien ne part au navigateur à part ok / message).
async function testIntegration(what) {
  try {
    if (what === 'unsplash') {
      const k = secret('unsplashKey');
      if (!k) return { ok: false, message: 'clé non configurée' };
      const r = await fetch('https://api.unsplash.com/photos/random?count=1', {
        headers: { Authorization: `Client-ID ${k}`, 'Accept-Version': 'v1' }, signal: AbortSignal.timeout(8000),
      });
      return r.ok ? { ok: true, message: `clé acceptée (${r.headers.get('x-ratelimit-remaining') ?? '?'} requêtes restantes cette heure)` }
        : { ok: false, message: `Unsplash répond ${r.status}` };
    }
    if (what === 'prometheus') {
      if (!promUrl()) return { ok: false, message: 'URL non configurée' };
      const r = await prom('/api/v1/query', { query: 'count(up)' });
      return { ok: true, message: `${r[0]?.value[1] ?? 0} cibles vues` };
    }
    if (what === 'things') {
      if (!things.enabled) return { ok: false, message: 'identifiants non configurés' };
      const l = await things.list();
      return { ok: true, message: `${l.items.length} tâches dans ${l.vue}${l.erreur ? ` (${l.erreur})` : ''}` };
    }
    if (what === 'github') return await projects.testGithub();
    if (what === 'claudecli') return await projects.testClaude();
    if (what === 'claude') {
      if (!secret('claudeSessionKey')) return { ok: false, message: 'clé non configurée' };
      claude.at = 0; claude.pauseUntil = 0;
      const u = await claudePayload();
      return u.erreur ? { ok: false, message: u.erreur } : { ok: true, message: `session à ${u.session?.pct ?? '?'} %` };
    }
  } catch (e) { return { ok: false, message: e.message }; }
  return { ok: false, message: 'test inconnu' };
}

const settingsRoutes = {
  'GET /api/settings/status': async req => ({
    configured: Boolean(auth?.hash) || authOpen(), open: authOpen(), loggedIn: authOpen() || guard.valid(tokenOf(req)),
  }),
  // premier passage : un mot de passe, ou { open: true } pour s'en passer
  'POST /api/settings/setup': async req => {
    const { password, open } = await jsonBody(req);
    if (auth) throw new HttpError(409, 'déjà configuré');
    if (open === true) {
      await setAuth({ disabled: true });
      log('paramètres : configurés SANS mot de passe depuis', clientIp(req));
      return { ok: true };
    }
    checkNewPassword(password);
    await setAuth({ hash: await hashPassword(password) });
    log('paramètres : mot de passe créé depuis', clientIp(req));
    return [200, { ok: true }, { 'Set-Cookie': sessionCookie(req, guard.open(), 12 * 3600) }];
  },
  // désactiver : il faut redonner le mot de passe actuel
  'POST /api/settings/password-off': async req => {
    requireAdmin(req);
    if (authOpen()) return { ok: true };
    const { current } = await jsonBody(req);
    await login(req, current);
    await setAuth({ disabled: true });
    guard.closeAll();
    log('paramètres : mot de passe DÉSACTIVÉ depuis', clientIp(req));
    return [200, { ok: true }, { 'Set-Cookie': sessionCookie(req, '', 0) }];
  },
  // réactiver depuis le mode sans mot de passe
  'POST /api/settings/password-on': async req => {
    requireAdmin(req);
    if (!authOpen()) throw new HttpError(409, 'mot de passe déjà actif');
    const { next } = await jsonBody(req);
    checkNewPassword(next);
    await setAuth({ hash: await hashPassword(next) });
    log('paramètres : mot de passe activé depuis', clientIp(req));
    return [200, { ok: true }, { 'Set-Cookie': sessionCookie(req, guard.open(), 12 * 3600) }];
  },
  'POST /api/settings/login': async req => {
    const { password } = await jsonBody(req);
    return [200, { ok: true }, { 'Set-Cookie': sessionCookie(req, await login(req, password), 12 * 3600) }];
  },
  'POST /api/settings/logout': async req => {
    await jsonBody(req);
    guard.close(tokenOf(req));
    return [200, { ok: true }, { 'Set-Cookie': sessionCookie(req, '', 0) }];
  },
  'GET /api/settings': async req => { requireAdmin(req); return settingsView(); },
  'POST /api/settings': async req => { requireAdmin(req); return saveSettings(await jsonBody(req, 256_000)); },
  'POST /api/settings/projects/analyse': async req => { requireAdmin(req); return projects.analyzeNow((await jsonBody(req)).repo); },
  'POST /api/settings/test': async req => { requireAdmin(req); return testIntegration((await jsonBody(req)).what); },
  'POST /api/settings/password': async req => {
    requireAdmin(req);
    const { current, next } = await jsonBody(req);
    await login(req, current); // revérifie l'actuel (et compte les échecs)
    checkNewPassword(next);
    await setAuth({ hash: await hashPassword(next) });
    guard.closeAll();
    log('paramètres : mot de passe changé');
    return [200, { ok: true }, { 'Set-Cookie': sessionCookie(req, guard.open(), 12 * 3600) }];
  },
};

const routes = {
  'GET /api/apps': async () => appsPayload(),
  'GET /api/health': () => health(),
  'GET /api/claude': async () => {
    if (config.aiProvider === 'none') return { actif: false };
    if (config.aiProvider === 'link') return { actif: true, mode: 'lien', nom: config.aiName, url: config.aiUrl };
    return claudePayload();
  },
  'GET /api/background': async () => (await background()) ?? {},
  // nouvelle photo à la demande ; elle reste jusqu'à l'heure suivante
  'POST /api/background/next': async req => { await jsonBody(req); return (await background(true)) ?? {}; },
  // bouton lune de l'accueil : sans session, ne touche qu'au réglage « Fonds sombres », et seulement si le bouton est affiché
  'POST /api/background/dark': async req => {
    const { on } = await jsonBody(req);
    if (!config.darkBgButton) throw new HttpError(403, 'bouton désactivé dans les paramètres');
    if (typeof on !== 'boolean') throw new HttpError(400, 'on : true ou false');
    if (on !== config.darkBg) await saveSettings({ general: { ...config.general, darkBg: on } });
    return (await background()) ?? {};
  },
  'GET /api/projects': async () => projects.view(),
  'GET /api/todo': async () => {
    const fromThings = await things.list();
    if (fromThings) return { ...fromThings, url: config.todoUrl || fromThings.url };
    return { url: config.todoUrl || null, ...(await readJson(path.join(DATA, 'todo.json'), { items: [] })) };
  },
  'POST /api/todo': async req => {
    const { titre } = await jsonBody(req);
    const t = typeof titre === 'string' ? titre.trim() : '';
    if (!t || t.length > 200) return [400, { error: 'titre de 1 à 200 caractères' }];
    return [201, await things.create(t)];
  },
  'POST /api/todo/complete': async req => {
    const { id } = await jsonBody(req);
    if (typeof id !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{16,24}$/.test(id)) return [400, { error: 'id invalide' }];
    return [200, await things.complete(id)];
  },
  'POST /api/todo/trash': async req => {
    const { id } = await jsonBody(req);
    if (typeof id !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{16,24}$/.test(id)) return [400, { error: 'id invalide' }];
    return [200, await things.trash(id)];
  },
  'POST /api/click': async req => {
    const id = (await readBody(req)).trim();
    if (!allApps().some(a => a.id === id)) return [400, { error: 'app inconnue' }];
    addClick(clicks, id);
    clickWrite = clickWrite.then(() => writeJson(CLICKS_FILE, clicks)).catch(e => log('clics', e.message));
    return [204, ''];
  },
  'GET /healthz': async () => ({ ok: true }),
  ...settingsRoutes,
};

// Prénom de l'intro « Bonjour … », injecté dans la page (échappé)
const escHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const handler = routes[`${req.method} ${url.pathname}`];
  try {
    if (handler) {
      const out = await handler(req);
      if (Array.isArray(out)) return send(res, out[0], out[1], undefined, out[2]);
      return send(res, 200, out);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'méthode' });
    if (url.pathname.startsWith('/icon/')) return await serveIcon(res, decodeURIComponent(url.pathname.slice(6)));
    let p = decodeURIComponent(url.pathname);
    if (p === '/') p = '/index.html';
    if (p === '/parametres') p = '/parametres.html';
    const file = path.normalize(path.join(PUBLIC, p));
    if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, { error: 'interdit' });
    let body = await fs.readFile(file);
    if (p === '/index.html') {
      body = body.toString('utf8').replace('<span class="w2">__NAME__</span>',
        config.name ? `<span class="w2">${escHtml(config.name)}</span>` : '')
        // To do / Avancement en haut : classe posée avant le premier rendu (pas de saut de mise en page)
        // + animation « Bonjour » désactivable : sans la classe intro, intro.js ne fait rien
        .replace('<html lang="fr" class="intro">', `<html lang="fr" class="${[config.intro !== false && 'intro', config.layout === 'top' && 'layout-top', config.darkBgButton && 'dark-btn'].filter(Boolean).join(' ')}">`);
    }
    send(res, 200, body, TYPES[path.extname(file)] ?? 'application/octet-stream', {
      'Cache-Control': p.endsWith('.html') ? 'no-cache' : 'public, max-age=300',
    });
  } catch (e) {
    if (e.code === 'ENOENT') return send(res, 404, { error: 'introuvable' });
    if (e instanceof HttpError) return send(res, e.status, { error: e.message });
    if (e instanceof SettingsError || e instanceof ProjectError) return send(res, 400, { error: e.message });
    log(req.method, url.pathname, e.message);
    send(res, 502, { error: e.message });
  }
});

await refreshStatus();
setInterval(refreshStatus, 60_000).unref();
background().catch(() => {});
projects.schedule().catch(e => log('avancement :', e.message));
// analyse hors planning, pour l'administrateur du serveur : docker kill -s USR2 accueil
process.on('SIGUSR2', () => projects.runAll('signal USR2').catch(e => log('avancement :', e.message)));
server.listen(PORT, () => log(`accueil sur :${PORT} — Prometheus ${promUrl() || 'non'} — Unsplash ${secret('unsplashKey') ? 'oui' : 'non'} — Things ${things.enabled ? 'oui' : 'non'}`));

for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => server.close(() => process.exit(0)));
