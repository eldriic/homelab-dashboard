// Logique pure, testée dans test/lib.test.js

/** Date locale AAAA-MM-JJ (fuseau du process, TZ=Europe/Paris en prod). */
export function dayKey(d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Créneau horaire AAAA-MM-JJTHH : une photo de fond par créneau. */
export function hourKey(d = new Date()) {
  return `${dayKey(d)}T${String(d.getHours()).padStart(2, '0')}`;
}

/** Ajoute un clic. clicks = { appId: { 'AAAA-MM-JJ': n } } ; purge au-delà de `keepDays`. */
export function addClick(clicks, id, now = new Date(), keepDays = 90) {
  const day = dayKey(now);
  clicks[id] ??= {};
  clicks[id][day] = (clicks[id][day] ?? 0) + 1;
  const limit = dayKey(new Date(now.getTime() - keepDays * 864e5));
  for (const app of Object.values(clicks)) {
    for (const d of Object.keys(app)) if (d < limit) delete app[d];
  }
  return clicks;
}

/**
 * Les `n` apps les plus cliquées sur `windowDays` jours.
 * Égalité ou pas assez de clics : on complète avec `defaults`, dans l'ordre.
 */
export function topFavorites(clicks, knownIds, defaults = [], n = 4, now = new Date(), windowDays = 30) {
  const from = dayKey(new Date(now.getTime() - windowDays * 864e5));
  const known = new Set(knownIds);
  const score = id => Object.entries(clicks[id] ?? {})
    .filter(([d]) => d >= from)
    .reduce((s, [, v]) => s + v, 0);
  const rank = id => { const i = defaults.indexOf(id); return i === -1 ? Infinity : i; };
  const scored = [...known]
    .map(id => ({ id, s: score(id) }))
    .filter(x => x.s > 0)
    .sort((a, b) => b.s - a.s || rank(a.id) - rank(b.id));
  const out = scored.slice(0, n).map(x => x.id);
  for (const id of defaults) {
    if (out.length >= n) break;
    if (known.has(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

/**
 * Transforme une série Prometheus (query_range, valeurs = taux de succès moyen
 * sur le pas) en `cells` cases. Un pas sans donnée devient null (case grise) :
 * on ne déguise pas un trou de collecte en « tout va bien ».
 */
export function statusCells(values, start, step, cells) {
  const byTs = new Map(values.map(([t, v]) => [Math.round(Number(t)), Number(v)]));
  const out = [];
  for (let i = 0; i < cells; i++) {
    const v = byTs.get(Math.round(start + i * step));
    out.push(v === undefined || Number.isNaN(v) ? null : cellLevel(v));
  }
  return out;
}

/**
 * Liste détaillée des sondes Blackbox pour le pop-up « Services ».
 * now / dur = résultats instantanés de probe_success / probe_duration_seconds,
 * hist = query_range par instance, toCells = série → cases de la frise.
 * Le groupe est la ligne de config.statusRows dont la regex couvre l'instance
 * (ancrée comme =~ en PromQL), le nom vient de config.probeNames puis du label `service`.
 */
export function probeList(now, dur, hist, config, toCells) {
  const rows = (config.statusRows ?? []).map(r => ({ name: r.name, re: new RegExp(`^(?:${r.instance})$`) }));
  const order = new Map(rows.map((r, i) => [r.name, i]));
  const durBy = new Map(dur.map(r => [r.metric.instance, Number(r.value[1])]));
  const histBy = new Map(hist.map(r => [r.metric.instance, r.values]));
  const graf = config.grafana;
  return now.map(r => {
    const inst = r.metric.instance;
    const ms = durBy.get(inst);
    return {
      instance: inst,
      name: config.probeNames?.[inst] ?? r.metric.service ?? inst,
      group: rows.find(g => g.re.test(inst))?.name ?? 'Autres',
      up: r.value[1] === '1',
      ms: Number.isFinite(ms) ? Math.round(ms * 1000) : null,
      cells: toCells(histBy.get(inst) ?? []),
      grafana: graf?.url && graf?.probeDashboard
        ? `${graf.url.replace(/\/$/, '')}/d/${graf.probeDashboard}/?${new URLSearchParams({ 'var-target': inst, from: 'now-24h', to: 'now' })}`
        : null,
    };
  }).sort((a, b) => (order.get(a.group) ?? 99) - (order.get(b.group) ?? 99) || a.name.localeCompare(b.name, 'fr'));
}

export function cellLevel(ratio) {
  if (ratio >= 0.999) return 'ok';
  if (ratio >= 0.9) return 'warn';
  return 'ko';
}

/** Aligne un pas sur une grille fixe pour que les cases ne glissent pas à chaque rafraîchissement. */
export function alignedRange(nowSec, step, cells) {
  const end = Math.floor(nowSec / step) * step;
  return { start: end - (cells - 1) * step, end, step };
}

/** URL d'icône : nom court → CDN dashboard-icons ; URL complète laissée telle quelle. */
export function iconUrl(icon) {
  if (!icon) return '';
  if (/^https?:\/\//.test(icon)) return icon;
  return `https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/png/${icon}.png`;
}

/** Ajoute les paramètres de référent exigés par les règles d'attribution Unsplash. */
export function withUtm(url, app = 'accueil') {
  if (!url) return url;
  const u = new URL(url);
  u.searchParams.set('utm_source', app);
  u.searchParams.set('utm_medium', 'referral');
  return u.toString();
}

// Usage de l'abonnement Claude (endpoint web claude.ai /api/organizations/{org}/usage, non officiel).
// five_hour = fenêtre glissante de 5 h, seven_day = semaine. utilization en %.
export function claudeUsage(raw) {
  const win = w => (w && Number.isFinite(Number(w.utilization))
    ? { pct: Math.max(0, Math.min(100, Math.round(Number(w.utilization)))), reset: w.resets_at ?? null }
    : null);
  return { session: win(raw?.five_hour), semaine: win(raw?.seven_day) };
}
