// Paramètres modifiables depuis la page (roue crantée) : stockés dans DATA/settings.json (600),
// par-dessus le fichier de config. Mot de passe des paramètres : DATA/auth.json (scrypt).
// Les secrets ne repartent jamais vers le navigateur : on ne renvoie que « configuré ou non ».
import crypto from 'node:crypto';

// ---------- secrets : réglage de la page, sinon variable d'environnement ----------
export const SECRETS = {
  unsplashKey: 'UNSPLASH_ACCESS_KEY',
  thingsEmail: 'THINGS_EMAIL',
  thingsPassword: 'THINGS_PASSWORD',
  claudeSessionKey: 'CLAUDE_SESSION_KEY',
  githubToken: 'GITHUB_TOKEN',
  claudeOauthToken: 'CLAUDE_CODE_OAUTH_TOKEN',
};

const GENERAL_DEFAULTS = {
  name: '', unsplashQuery: 'landscape', prometheusUrl: '', grafanaUrl: '', grafanaProbeDashboard: '',
  thingsArea: '', todoUrl: '', layout: 'bottom', intro: true, darkBg: false, darkBgButton: true,
  aiProvider: 'claude', aiName: '', aiUrl: '',
};

export class SettingsError extends Error {}
const fail = msg => { throw new SettingsError(msg); };

const str = (v, max, label) => {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') fail(`${label} : texte attendu`);
  const s = v.trim();
  if (s.length > max) fail(`${label} : ${max} caractères au plus`);
  if (/[\u0000-\u001f\u007f]/.test(s)) fail(`${label} : caractères de contrôle interdits`);
  return s;
};
const httpUrl = (v, label, { required = false } = {}) => {
  const s = str(v, 500, label);
  if (!s) { if (required) fail(`${label} : obligatoire`); return ''; }
  let u;
  try { u = new URL(s); } catch { fail(`${label} : URL invalide`); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') fail(`${label} : URL en http:// ou https://`);
  return s;
};
export const slugify = s => String(s ?? '').replace(/œ/g, 'oe').replace(/Œ/g, 'OE').replace(/æ/g, 'ae').replace(/Æ/g, 'AE').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

/** Réglages généraux (prénom, animation d'ouverture, Unsplash, Prometheus, Grafana, Things, lien To do). */
export function validateGeneral(g = {}) {
  if (typeof g !== 'object' || Array.isArray(g)) fail('réglages : objet attendu');
  const todoUrl = str(g.todoUrl, 500, 'Lien To do');
  if (todoUrl && !/^(https?:\/\/|things:\/\/\/)/.test(todoUrl)) fail('Lien To do : http://, https:// ou things:///');
  const dash = str(g.grafanaProbeDashboard, 64, 'Tableau Grafana');
  if (dash && !/^[\w-]+$/.test(dash)) fail('Tableau Grafana : identifiant (lettres, chiffres, - et _)');
  return {
    name: str(g.name, 40, 'Prénom'),
    unsplashQuery: str(g.unsplashQuery, 80, 'Thème des photos') || GENERAL_DEFAULTS.unsplashQuery,
    prometheusUrl: httpUrl(g.prometheusUrl, 'Prometheus').replace(/\/+$/, ''),
    grafanaUrl: httpUrl(g.grafanaUrl, 'Grafana').replace(/\/+$/, ''),
    grafanaProbeDashboard: dash,
    thingsArea: str(g.thingsArea, 60, 'Zone Things'),
    todoUrl,
    layout: g.layout === 'top' ? 'top' : 'bottom',
    intro: g.intro !== false,
    darkBg: g.darkBg === true,
    darkBgButton: g.darkBgButton !== false,
    ...validateAi(g),
  };
}

/** Pastille IA en haut : jauge Claude (abonnement), simple lien vers une autre IA, ou rien. */
function validateAi(g) {
  const aiProvider = ['claude', 'link', 'none'].includes(g.aiProvider) ? g.aiProvider : 'claude';
  const aiName = str(g.aiName, 30, 'Nom de l’IA');
  const aiUrl = httpUrl(g.aiUrl, 'Adresse de l’IA');
  if (aiProvider === 'link' && (!aiName || !aiUrl)) fail('Lien vers une IA : nom et adresse obligatoires');
  return { aiProvider, aiName, aiUrl };
}

/** Catégories et apps. Les id manquants sont tirés du nom ; ils doivent rester uniques. */
export function validateCategories(cats) {
  if (!Array.isArray(cats)) fail('catégories : liste attendue');
  if (cats.length > 30) fail('30 catégories au plus');
  const ids = new Set();
  return cats.map((c, ci) => {
    if (!c || typeof c !== 'object') fail(`catégorie ${ci + 1} : objet attendu`);
    const name = str(c.name, 40, `Nom de la catégorie ${ci + 1}`) || fail(`catégorie ${ci + 1} : nom obligatoire`);
    if (!Array.isArray(c.apps ?? [])) fail(`${name} : liste d'apps attendue`);
    if ((c.apps ?? []).length > 100) fail(`${name} : 100 apps au plus`);
    return {
      name,
      apps: (c.apps ?? []).map((a, ai) => {
        const where = `${name}, app ${ai + 1}`;
        if (!a || typeof a !== 'object') fail(`${where} : objet attendu`);
        const appName = str(a.name, 60, `${where} (nom)`) || fail(`${where} : nom obligatoire`);
        let id = str(a.id, 40, `${appName} (id)`);
        if (id && !/^[a-z0-9][a-z0-9-]*$/.test(id)) fail(`${appName} : id en minuscules, chiffres et tirets`);
        if (!id) {
          const base = slugify(appName) || 'app';
          id = base;
          for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
        }
        if (ids.has(id)) fail(`id en double : ${id}`);
        ids.add(id);
        const icon = str(a.icon, 500, `${appName} (icône)`);
        if (icon && !/^[a-z0-9][a-z0-9-]*$/.test(icon) && !/^https?:\/\//.test(icon)) {
          fail(`${appName} : icône = nom dashboard-icons (ex. proxmox) ou URL http(s)`);
        }
        if (icon && /^https?:\/\//.test(icon)) httpUrl(icon, `${appName} (icône)`);
        let check = a.check ?? true;
        if (check !== true && check !== false) check = httpUrl(check, `${appName} (URL de vérification)`) || true;
        const out = {
          id, name: appName,
          sub: str(a.sub, 80, `${appName} (sous-titre)`),
          url: httpUrl(a.url, `${appName} (adresse)`, { required: true }),
          icon,
        };
        const short = str(a.short, 20, `${appName} (nom court)`);
        if (short) out.short = short;
        if (check !== true) out.check = check;
        return out;
      }),
    };
  });
}

export function validateFavorites(f, knownIds) {
  if (!f || typeof f !== 'object') fail('favoris : objet attendu');
  if (f.mode !== 'auto' && f.mode !== 'manual') fail('favoris : mode « auto » ou « manual »');
  if (!Array.isArray(f.apps ?? [])) fail('favoris : liste attendue');
  const known = new Set(knownIds);
  const apps = [...new Set((f.apps ?? []).filter(id => typeof id === 'string' && id))];
  if (apps.length > 4) fail('favoris : 4 apps au plus');
  const unknown = apps.find(id => !known.has(id));
  if (unknown) fail(`favoris : app inconnue (${unknown})`);
  return { mode: f.mode, apps };
}

/** Nouveau secret : null = effacer (retour à la variable d'environnement), texte = remplacer. */
export function validateSecret(key, v) {
  if (!(key in SECRETS)) fail(`secret inconnu : ${key}`);
  if (v === null) return null;
  if (typeof v !== 'string') fail(`${key} : texte attendu`);
  // jetons copiés depuis un terminal : les coupures de ligne y insèrent des espaces
  const s = ['githubToken', 'claudeOauthToken'].includes(key) ? v.replace(/\s+/g, '') : v.trim();
  if (!s) fail(`${key} : vide (pour effacer, utiliser « Effacer »)`);
  if (s.length > 1000) fail(`${key} : trop long`);
  // finit dans des en-têtes HTTP (Authorization, Cookie) : pas de retour ligne ni de « ; »
  if (/[\u0000-\u001f\u007f;]/.test(s)) fail(`${key} : caractères interdits`);
  return s;
}

/** Configuration effective = fichier de config + réglages de la page (+ variables d'environnement). */
export function effectiveConfig(file, stored, env = process.env) {
  const f = file ?? {};
  const s = stored ?? {};
  const general = {
    ...GENERAL_DEFAULTS,
    name: f.name ?? '',
    unsplashQuery: f.unsplashQuery ?? GENERAL_DEFAULTS.unsplashQuery,
    prometheusUrl: (f.prometheusUrl ?? env.PROMETHEUS_URL ?? '').replace(/\/+$/, ''),
    grafanaUrl: f.grafana?.url ?? '',
    grafanaProbeDashboard: f.grafana?.probeDashboard ?? '',
    thingsArea: f.thingsArea ?? '',
    todoUrl: f.todoUrl ?? '',
    layout: f.layout === 'top' ? 'top' : 'bottom',
    intro: f.intro !== false,
    darkBg: f.darkBg === true,
    darkBgButton: f.darkBgButton !== false,
    ...(s.general ?? {}),
  };
  const categories = s.categories ?? f.categories ?? [];
  const favorites = s.favorites ?? { mode: 'auto', apps: f.defaultFavorites ?? [] };
  return {
    ...f,
    ...general,
    general,
    grafana: { url: general.grafanaUrl, probeDashboard: general.grafanaProbeDashboard },
    categories,
    favorites,
    defaultFavorites: favorites.apps,
    projects: s.projects ?? f.projects ?? [],
    nodes: f.nodes ?? [],
    statusRows: f.statusRows ?? [],
    probeNames: f.probeNames ?? {},
  };
}

export function secretValue(stored, key, env = process.env) {
  return stored?.secrets?.[key] || env[SECRETS[key]] || '';
}
export function secretStatus(stored, env = process.env) {
  return Object.fromEntries(Object.keys(SECRETS).map(k => [k,
    stored?.secrets?.[k] ? 'settings' : env[SECRETS[k]] ? 'env' : null]));
}

// ---------- mot de passe des paramètres ----------
const SCRYPT = { N: 16384, r: 8, p: 1 };
const scrypt = (pw, salt, o = SCRYPT) => new Promise((res, rej) =>
  crypto.scrypt(pw, salt, 64, { ...o, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? rej(e) : res(k))));

export async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pw, salt);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${key.toString('base64')}`;
}
export async function verifyPassword(pw, stored) {
  const [alg, N, r, p, salt, hash] = String(stored ?? '').split('$');
  if (alg !== 'scrypt' || !hash) return false;
  const want = Buffer.from(hash, 'base64');
  const got = await scrypt(String(pw), Buffer.from(salt, 'base64'), { N: Number(N), r: Number(r), p: Number(p) });
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}
export function checkNewPassword(pw) {
  if (typeof pw !== 'string' || pw.length < 10) fail('mot de passe : 10 caractères au moins');
  if (pw.length > 200) fail('mot de passe : 200 caractères au plus');
  return pw;
}

/** Sessions en mémoire (perdues au redémarrage) + limite de tentatives par IP et globale. */
export function createGuard({ ttl = 12 * 3600e3, maxFails = 5, lock = 15 * 60e3, now = Date.now } = {}) {
  const sessions = new Map(); // jeton -> expiration
  const fails = new Map();    // ip -> { n, until }
  let global = { n: 0, since: now() };
  return {
    open() {
      for (const [t, exp] of sessions) if (exp < now()) sessions.delete(t);
      if (sessions.size >= 50) sessions.delete(sessions.keys().next().value);
      const token = crypto.randomBytes(32).toString('base64url');
      sessions.set(token, now() + ttl);
      return token;
    },
    valid(token) {
      const exp = token && sessions.get(token);
      if (!exp) return false;
      if (exp < now()) { sessions.delete(token); return false; }
      return true;
    },
    close(token) { sessions.delete(token); },
    closeAll() { sessions.clear(); },
    locked(ip) {
      if (now() - global.since > lock) global = { n: 0, since: now() };
      const f = fails.get(ip);
      return (f && f.until > now()) || global.n >= maxFails * 4;
    },
    failed(ip) {
      const f = fails.get(ip) ?? { n: 0, until: 0 };
      f.n += 1;
      if (f.n >= maxFails) { f.until = now() + lock; f.n = 0; }
      fails.set(ip, f);
      global.n += 1;
    },
    succeeded(ip) { fails.delete(ip); },
  };
}

export function readCookie(header, name) {
  for (const part of String(header ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}
