import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCreate, buildCreateArea, emptyState, fold } from '@vanpana/things-ts-sdk';
import { createThings, toItem, isoDay, HttpError, normTitle } from '../things.js';

const TZ = 'Europe/Paris';
const NOW = new Date('2026-12-02T10:00:00Z');
const commitOf = (...items) => Object.fromEntries(items.map(i => [i.uuid, { t: i.action, e: i.kind, p: i.payload }]));

// Faux Things Cloud : juste ce que le SDK appelle (compte, tête, pages, commit avec ancestor-index).
function fakeCloud({ password = 'pw', commits = [] } = {}) {
  const calls = [];
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const fetch = async (url, init) => {
    const u = new URL(url);
    calls.push(`${init.method} ${u.pathname}`);
    if (/^\/version\/1\/account\/[^/]+$/.test(u.pathname)) {
      if (init.headers.Authorization !== `Password ${encodeURIComponent(password)}`) return json({}, 401);
      return json({ 'history-key': 'HK', status: 'SYAccountStatusActive', email: 'x', issues: null, 'SLA-version-accepted': '1', 'maildrop-email': '' });
    }
    if (u.pathname === '/version/1/history/HK') {
      return json({ 'latest-server-index': commits.length, 'latest-schema-version': 301, 'latest-total-content-size': 0 });
    }
    if (u.pathname === '/version/1/history/HK/items') {
      const s = Number(u.searchParams.get('start-index'));
      return json({ items: commits.slice(s), 'current-item-index': commits.length, schema: 301, 'end-total-content-size': 0, 'latest-total-content-size': 0 });
    }
    if (u.pathname === '/version/1/history/HK/commit' && init.method === 'POST') {
      if (Number(u.searchParams.get('ancestor-index')) !== commits.length) return json({}, 409);
      commits.push(JSON.parse(init.body));
      return json({ 'server-head-index': commits.length });
    }
    return json({}, 404);
  };
  return { fetch, commits, calls };
}

function memStore() {
  const files = new Map();
  return {
    files,
    readJson: async (f, fb) => (files.has(f) ? structuredClone(files.get(f)) : fb),
    writeJson: async (f, d) => { files.set(f, structuredClone(d)); },
  };
}

const make = (cloud, extra = {}) => createThings({
  email: 'moi@example.org', password: 'pw', file: '/data/things-state.json', timeZone: TZ,
  ...memStore(), log: () => {}, fetch: cloud.fetch, ...extra,
});

test('isoDay : minuit UTC → AAAA-MM-JJ', () => {
  assert.equal(isoDay(new Date(Date.UTC(2026, 11, 4))), '2026-12-04');
  assert.equal(isoDay(null), null);
});

test('toItem : titre, retard, liste = projet ou zone', () => {
  const s = emptyState();
  const t = buildCreate({ title: 'Documenter le serveur', when: 'today' }, { timeZone: TZ, now: NOW });
  fold(s, [commitOf(t)]);
  const task = { uuid: t.uuid, title: 'Documenter le serveur', parentTaskIds: [], areaIds: [], deadlineDate: new Date(Date.UTC(2026, 10, 30)) };
  const it = toItem(s, task, '2026-12-02', new Set());
  assert.deepEqual(it, { id: t.uuid, titre: 'Documenter le serveur', echeance: '2026-11-30', retard: true, liste: null, recurrente: false, fait: false });
});

test('désactivé sans identifiants : list() = null, écriture refusée', async () => {
  const th = createThings({ ...memStore(), log: () => {}, file: '/f' });
  assert.equal(th.enabled, false);
  assert.equal(await th.list(), null);
  await assert.rejects(th.create('x'), e => e instanceof HttpError && e.status === 404);
});

test('lecture : vue Aujourd’hui depuis le cloud, état persisté', async () => {
  const a = buildCreate({ title: 'Aujourd’hui', when: 'today' }, { timeZone: TZ });
  const b = buildCreate({ title: 'Inbox, pas aujourd’hui', when: 'inbox' }, { timeZone: TZ });
  const cloud = fakeCloud({ commits: [commitOf(a), commitOf(b)] });
  const store = memStore();
  const th = make(cloud, store);
  const out = await th.list();
  assert.equal(out.source, 'things');
  assert.deepEqual(out.items.map(i => i.titre), ['Aujourd’hui']);
  assert.equal(store.files.get('/data/things-state.json').cursor, 2);
  // 2ᵉ lecture dans la minute : aucune requête réseau
  const n = cloud.calls.length;
  await th.list();
  assert.equal(cloud.calls.length, n);
});

test('créer puis cocher : commits envoyés sur la bonne tête, la tâche sort de la vue', async () => {
  const cloud = fakeCloud();
  const th = make(cloud);
  const { id } = await th.create('Tester Tailscale');
  assert.equal(cloud.commits.length, 1);
  assert.equal(cloud.commits[0][id].e, 'Task7');
  assert.equal((await th.list()).items[0].titre, 'Tester Tailscale');
  await th.complete(id);
  assert.equal(cloud.commits.length, 2);
  assert.equal(cloud.commits[1][id].p.ss, 3);
  assert.deepEqual((await th.list()).items, []);
});

test('poubelle : la tâche part à la corbeille Things (tr), sort de la vue', async () => {
  const cloud = fakeCloud();
  const th = make(cloud);
  const { id } = await th.create('À jeter');
  await th.trash(id);
  assert.equal(cloud.commits.length, 2);
  assert.equal(cloud.commits[1][id].p.tr, true);
  assert.deepEqual((await th.list()).items, []);
});

test('cocher une tâche inconnue : 409, rien n’est envoyé', async () => {
  const cloud = fakeCloud();
  const th = make(cloud);
  await assert.rejects(th.complete('1111111111111111111111'), e => e instanceof HttpError && e.status === 409);
  assert.equal(cloud.commits.length, 0);
});

test('mot de passe avec % et espace : envoyé encodé (sinon 400 côté serveur)', async () => {
  const cloud = fakeCloud({ password: 'a%b c' });
  const th = make(cloud, { password: 'a%b c' });
  assert.equal((await th.list()).source, 'things');
});

test('mot de passe refusé : erreur, puis plus aucun appel pendant 1 h', async () => {
  const cloud = fakeCloud({ password: 'autre' });
  const th = make(cloud);
  await assert.rejects(th.list());
  const n = cloud.calls.length;
  await assert.rejects(th.list(), e => e.status === 503);
  assert.equal(cloud.calls.length, n);
});

test('normTitle : emoji et casse ignorés', () => {
  assert.equal(normTitle('✏️Perso'), 'perso');
  assert.equal(normTitle(' ✈️Voyage  '), 'voyage');
});

test('zone Perso : seulement ses tâches ouvertes (hors « Un jour »), ajout rangé dans la zone', async () => {
  const perso = buildCreateArea({ title: '✏️Perso' });
  const voyage = buildCreateArea({ title: '✈️Voyage' });
  const inPerso = (title, when = 'anytime') => { const i = buildCreate({ title, when }, { timeZone: TZ }); i.payload.ar = [perso.uuid]; return i; };
  const a = inPerso('Rendre le livre');
  const b = inPerso('Un jour peut-être', 'someday');
  const c = buildCreate({ title: 'Passeport', when: 'anytime' }, { timeZone: TZ }); c.payload.ar = [voyage.uuid];
  const d = buildCreate({ title: 'Aujourd’hui hors zone', when: 'today' }, { timeZone: TZ });
  const cloud = fakeCloud({ commits: [commitOf(perso, voyage), commitOf(a, b, c, d)] });
  const th = make(cloud, { area: 'Perso' });
  const out = await th.list();
  assert.equal(out.vue, 'Perso');
  assert.equal(out.url, `things:///show?id=${perso.uuid}`);
  assert.deepEqual(out.items.map(i => [i.titre, i.liste]), [['Rendre le livre', null]]);

  const { id } = await th.create('Appeler le garage');
  assert.equal(cloud.commits.length, 4);                 // création + rangement
  assert.equal(cloud.commits[2][id].t, 0);
  assert.deepEqual(cloud.commits[3][id].p.ar, [perso.uuid]);
  assert.deepEqual((await th.list()).items.map(i => i.titre).sort(), ['Appeler le garage', 'Rendre le livre']);
});

test('zone introuvable : repli sur Aujourd’hui avec un message', async () => {
  const t = buildCreate({ title: 'X', when: 'today' }, { timeZone: TZ });
  const th = make(fakeCloud({ commits: [commitOf(t)] }), { area: 'Perso' });
  const out = await th.list();
  assert.equal(out.vue, 'Aujourd’hui');
  assert.match(out.erreur, /introuvable/);
  assert.equal(out.items.length, 1);
});
