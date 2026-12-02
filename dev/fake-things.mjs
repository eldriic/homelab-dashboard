// Dev seulement : `node --import ./dev/fake-things.mjs server.js` remplace Things Cloud
// par un faux en mémoire (aucun appel réseau vers culturedcode.com).
import { buildCreate, buildCreateArea } from '@vanpana/things-ts-sdk';
const perso = buildCreateArea({ title: '✏️Perso' });
const TZ = 'Europe/Paris';
const c = (title, when = 'today', extra = {}) => { const i = buildCreate({ title, when }, { timeZone: TZ }); Object.assign(i.payload, extra); return { [i.uuid]: { t: i.action, e: i.kind, p: i.payload } }; };
const day = n => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); return d.getTime() / 1000 + n * 86400; };
const commits = [
  { [perso.uuid]: { t: perso.action, e: perso.kind, p: perso.payload } },
  c('Documenter le serveur', 'anytime', { dd: day(-2), sr: null }),
  c('Vérifier les vzdump'),
  c('Accueil : brancher Things', 'today', { dd: day(2) }),
  c('Lait, café', 'anytime', { ar: [perso.uuid] }),
  c('Rendre le livre à la médiathèque', 'anytime', { ar: [perso.uuid], dd: day(-1) }),
  c('Prendre RDV dentiste', 'anytime', { ar: [perso.uuid] }),
  c('Renouveler la carte d’identité', 'anytime', { ar: [perso.uuid], dd: day(20) }),
  c('Trier les photos de l’été', 'anytime', { ar: [perso.uuid] }),
  c('Offrir un cadeau à Léa', 'anytime', { ar: [perso.uuid], dd: day(5) }),
  c('Résilier l’abonnement salle de sport', 'anytime', { ar: [perso.uuid] }),
  c('Appeler le garage', 'anytime', { ar: [perso.uuid] }),
  c('Tester Tailscale', 'today', { dd: day(13) }),
];
const real = globalThis.fetch;
const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url);
  if (u.hostname !== 'cloud.culturedcode.com') return real(url, init);
  if (/^\/version\/1\/account\/[^/]+$/.test(u.pathname)) return json({ 'history-key': 'HK', status: 'SYAccountStatusActive' });
  if (u.pathname === '/version/1/history/HK') return json({ 'latest-server-index': commits.length, 'latest-schema-version': 301, 'latest-total-content-size': 0 });
  if (u.pathname.endsWith('/items')) { const s = +u.searchParams.get('start-index'); return json({ items: commits.slice(s), 'current-item-index': commits.length, schema: 301, 'end-total-content-size': 0, 'latest-total-content-size': 0 }); }
  if (u.pathname.endsWith('/commit')) { if (+u.searchParams.get('ancestor-index') !== commits.length) return json({}, 409); commits.push(JSON.parse(init.body)); return json({ 'server-head-index': commits.length }); }
  return json({}, 404);
};
