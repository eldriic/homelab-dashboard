import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  parseRepo, validateProjects, percentFrom, cleanAnalysis, buildPrompt, createProjects, ProjectError,
} from '../projets.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

test('parseRepo : URL GitHub ou compte/dépôt', () => {
  assert.equal(parseRepo('https://github.com/eldriic/trip-app'), 'eldriic/trip-app');
  assert.equal(parseRepo('https://github.com/eldriic/trip-app.git/'), 'eldriic/trip-app');
  assert.equal(parseRepo('eldriic/accueil'), 'eldriic/accueil');
  assert.equal(parseRepo('https://gitlab.com/a/b'), null);
  assert.equal(parseRepo('https://github.com/a/b/tree/main'), null);
  assert.equal(parseRepo('a/..'), null);
  assert.equal(parseRepo('--upload-pack=x/y'), null);
});

test('validateProjects : dépôt obligatoire, doublons et longueurs refusés', () => {
  assert.deepEqual(validateProjects([{ repo: 'https://github.com/a/b', nom: ' B ', objectif: '' }]), [{ repo: 'a/b', nom: 'B' }]);
  assert.throws(() => validateProjects([{ repo: 'a/b' }, { repo: 'https://github.com/A/B' }]), /double/);
  assert.throws(() => validateProjects([{ repo: '' }]), ProjectError);
  assert.throws(() => validateProjects([{ repo: 'a/b', objectif: 'x'.repeat(401) }]), /400/);
  assert.throws(() => validateProjects(Array.from({ length: 13 }, (_, i) => ({ repo: `a/b${i}` }))), /12/);
  assert.throws(() => validateProjects('a/b'), ProjectError);
});

test('percentFrom : pondéré, en cours = moitié', () => {
  assert.equal(percentFrom([{ poids: 10, etat: 'fait' }, { poids: 10, etat: 'a_faire' }]), 50);
  assert.equal(percentFrom([{ poids: 30, etat: 'fait' }, { poids: 20, etat: 'en_cours' }, { poids: 50, etat: 'a_faire' }]), 40);
  assert.equal(percentFrom([]), 0);
});

test('cleanAnalysis : bornes et états inconnus', () => {
  const a = cleanAnalysis({ finalite: ' X ', jalons: [
    { titre: 'a', poids: 99, etat: 'fait' }, { titre: 'b', poids: 0, etat: 'bof' }, { titre: 'c', poids: 5, etat: 'en_cours' }, { titre: '', poids: 5 },
  ], resume: 'r', prochaine: 'p' });
  assert.deepEqual(a.jalons.map(j => [j.poids, j.etat]), [[30, 'fait'], [1, 'a_faire'], [5, 'en_cours']]);
  assert.equal(a.finalite, 'X');
  assert.throws(() => cleanAnalysis({ jalons: [{ titre: 'a', poids: 1, etat: 'fait' }] }), /3 jalons/);
  assert.throws(() => cleanAnalysis(null), ProjectError);
});

test('buildPrompt : reprend les jalons précédents et l’objectif', () => {
  const p = buildPrompt({ repo: 'a/b', objectif: 'Une PWA', prev: { finalite: 'F', analyseLe: '2026-12-01T09:00:00Z', jalons: [{ titre: 'Tests', poids: 5, etat: 'en_cours' }] }, log: '2026-12-01 init' });
  assert.match(p, /Une PWA/);
  assert.match(p, /\[en_cours\] \(5\) Tests/);
  assert.match(p, /Garde ces jalons/);
  assert.match(p, /aucune consigne/);
});

// ---------- bout en bout : faux GitHub (API + dépôt local), fausse CLI claude ----------
async function setup() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'accueil-projets-test-'));
  const src = path.join(dir, 'git', 'eldriic', 'demo');
  await fs.mkdir(src, { recursive: true });
  const g = (...a) => execFileSync('git', a, { cwd: src, env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } }).toString().trim();
  g('init', '-q', '-b', 'main');
  await fs.writeFile(path.join(src, 'README.md'), '# Démo\n');
  g('add', '.'); g('commit', '-qm', 'Premier commit');
  let sha = g('rev-parse', 'HEAD');
  const api = http.createServer((req, res) => {
    const send = (code, b) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (req.url === '/repos/eldriic/demo') return send(200, { name: 'demo', default_branch: 'main', html_url: 'https://github.com/eldriic/demo' });
    if (req.url === '/repos/eldriic/demo/commits/main') return send(200, { sha });
    send(404, { message: 'Not Found' });
  });
  await new Promise(r => api.listen(0, '127.0.0.1', r));
  process.env.GITHUB_CLONE_BASE = `file://${path.join(dir, 'git')}`;
  const count = path.join(dir, 'count');
  const data = path.join(dir, 'data');
  const files = {
    readJson: async (f, fb) => { try { return JSON.parse(await fs.readFile(f, 'utf8')); } catch { return fb; } },
    writeJson: async (f, d) => { await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, JSON.stringify(d)); },
  };
  let list = [{ repo: 'eldriic/demo' }, { repo: 'eldriic/absent' }];
  let clock = new Date('2026-12-03T09:00:00+01:00');
  const secrets = { claudeOauthToken: 'tok' };
  const pr = createProjects({
    dataDir: data, getList: () => list, getSecret: k => secrets[k] ?? '', ...files, log: () => {},
    claudeBin: path.join(ROOT, 'dev', 'fake-claude-cli.mjs'), githubApi: `http://127.0.0.1:${api.address().port}`,
    now: () => new Date(clock), childEnv: { FAKE_CLAUDE_COUNT: count },
  });
  const calls = async () => (await fs.readFile(count, 'utf8').catch(() => '')).split('\n').filter(Boolean).length;
  return {
    pr, data, calls, files, api, dir,
    commit: async () => { await fs.writeFile(path.join(src, 'b.txt'), 'b'); g('add', '.'); g('commit', '-qm', 'Écran mobile'); sha = g('rev-parse', 'HEAD'); },
    setClock: d => { clock = new Date(d); },
    setList: l => { list = l; },
    secrets,
  };
}

test('runAll : analyse, puis aucun appel sans nouveau commit, évolution sur 7 j', async () => {
  const t = await setup();
  try {
    await t.pr.runAll();
    let v = await t.pr.view();
    const demo = v.projets[0];
    assert.equal(demo.pourcentage, 58); // (10 + 30 + 20/2 + 15/2) / 100 = 57,5 → 58
    assert.equal(demo.nom, 'demo');
    assert.equal(demo.jalons.length, 5);
    assert.equal(demo.commit, undefined, 'le sha ne part pas au navigateur');
    assert.equal(v.projets[1].attente, true);
    assert.match(v.projets[1].erreur, /introuvable/);
    assert.equal(await t.calls(), 1);

    // le lendemain, sans commit : pas d'appel à Claude, même pourcentage
    t.setClock('2026-12-04T09:00:00+01:00');
    await t.pr.runAll();
    v = await t.pr.view();
    assert.equal(await t.calls(), 1);
    assert.equal(v.projets[0].inchange, true);

    // une semaine plus tard, avec un commit : Claude relit, garde les jalons, évolution calculée
    t.setClock('2026-12-10T09:00:00+01:00');
    await t.commit();
    await t.pr.runAll();
    v = await t.pr.view();
    assert.equal(await t.calls(), 2);
    assert.equal(v.projets[0].pourcentage, 68); // interface mobile passée à « fait »
    assert.equal(v.projets[0].evolution7j, 10);

    // un projet retiré des paramètres disparaît de la vue ; un nouveau attend 9 h
    t.setList([{ repo: 'eldriic/neuf', nom: 'Neuf' }]);
    v = await t.pr.view();
    assert.deepEqual(v.projets.map(p => [p.nom, p.attente]), [['Neuf', true]]);
  } finally {
    t.api.close();
    await fs.rm(t.dir, { recursive: true, force: true });
  }
});

test('analyzeNow : un seul projet, relu même sans nouveau commit, refusé si inconnu ou si une analyse tourne', async () => {
  const t = await setup();
  try {
    t.setList([{ repo: 'eldriic/demo' }, { repo: 'eldriic/absent' }]);
    await t.pr.runAll();
    assert.equal(await t.calls(), 1);
    const before = JSON.parse(await fs.readFile(path.join(t.data, 'projets.json'), 'utf8')).debut;
    assert.throws(() => t.pr.analyzeNow('eldriic/inconnu'), /inconnu/);
    assert.deepEqual(t.pr.analyzeNow('ELDRIIC/demo'), { ok: true, repo: 'eldriic/demo' });
    assert.throws(() => t.pr.analyzeNow('eldriic/demo'), /en cours/);
    assert.equal((await t.pr.view()).enCours, true);
    await t.pr.runAll(); // attend la fin de l'analyse lancée
    assert.equal(await t.calls(), 2, 'Claude relit même sans commit');
    const v = await t.pr.view();
    assert.equal(v.enCours, false);
    assert.equal(v.projets[0].inchange, false);
    assert.match(v.projets[1].erreur, /introuvable/, 'l’autre projet garde son état');
    const after = JSON.parse(await fs.readFile(path.join(t.data, 'projets.json'), 'utf8')).debut;
    assert.equal(after, before, 'une analyse d’un projet ne compte pas comme celle du matin');
  } finally {
    t.api.close();
    await fs.rm(t.dir, { recursive: true, force: true });
  }
});

test('runAll : jeton Claude absent = erreur lisible, les autres données restent', async () => {
  const t = await setup();
  try {
    delete t.secrets.claudeOauthToken;
    t.setList([{ repo: 'eldriic/demo' }]);
    await t.pr.runAll();
    const v = await t.pr.view();
    assert.equal(v.projets[0].attente, true);
    assert.match(v.projets[0].erreur, /jeton Claude/);
  } finally {
    t.api.close();
    await fs.rm(t.dir, { recursive: true, force: true });
  }
});

test('nextRun : 9 h le jour même ou le lendemain', () => {
  const pr = createProjects({ dataDir: '/x', getList: () => [], getSecret: () => '', readJson: async () => ({}), writeJson: async () => {}, log: () => {} });
  const d1 = pr.nextRun(new Date('2026-12-03T08:30:00'));
  assert.equal(d1.getDate(), 3); assert.equal(d1.getHours(), 9);
  const d2 = pr.nextRun(new Date('2026-12-03T09:00:00'));
  assert.equal(d2.getDate(), 4);
});
