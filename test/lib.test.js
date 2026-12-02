import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addClick, topFavorites, statusCells, cellLevel, alignedRange, iconUrl, withUtm, dayKey, hourKey, claudeUsage, probeList } from '../lib.js';

const NOW = new Date('2026-12-02T12:00:00');

test('addClick compte par jour et purge les vieux jours', () => {
  const c = { old: { '2026-01-01': 5 } };
  addClick(c, 'a', NOW);
  addClick(c, 'a', NOW);
  assert.equal(c.a[dayKey(NOW)], 2);
  assert.deepEqual(c.old, {});
});

test('topFavorites : classement par clics, complété par les défauts', () => {
  const ids = ['a', 'b', 'c', 'd', 'e'];
  const clicks = { e: { '2026-12-01': 9 }, c: { '2026-11-30': 3 }, b: { '2025-01-01': 50 } };
  assert.deepEqual(topFavorites(clicks, ids, ['a', 'b', 'c', 'd'], 4, NOW), ['e', 'c', 'a', 'b']);
});

test('topFavorites : égalité départagée par l’ordre des défauts, ids inconnus ignorés', () => {
  const clicks = { b: { '2026-12-01': 1 }, a: { '2026-12-01': 1 }, zz: { '2026-12-01': 99 } };
  assert.deepEqual(topFavorites(clicks, ['a', 'b'], ['a', 'b', 'x'], 4, NOW), ['a', 'b']);
});

test('statusCells : un trou de collecte reste un trou', () => {
  const vals = [[1000, '1'], [2800, '0.95'], [6400, '0.2']];
  assert.deepEqual(statusCells(vals, 1000, 1800, 4), ['ok', 'warn', null, 'ko']);
});

test('cellLevel', () => {
  assert.equal(cellLevel(1), 'ok');
  assert.equal(cellLevel(0.93), 'warn');
  assert.equal(cellLevel(0.5), 'ko');
});

test('alignedRange : bornes alignées sur le pas', () => {
  const r = alignedRange(10_000, 1800, 48);
  assert.equal(r.end % 1800, 0);
  assert.equal((r.end - r.start) / 1800, 47);
});

test('iconUrl et withUtm', () => {
  assert.equal(iconUrl('proxmox'), 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/png/proxmox.png');
  assert.equal(iconUrl('http://x/y.png'), 'http://x/y.png');
  assert.match(withUtm('https://unsplash.com/@x'), /utm_source=accueil&utm_medium=referral/);
});

test('hourKey : un créneau par heure', () => {
  assert.equal(hourKey(new Date('2026-12-02T09:05:00')), '2026-12-02T09');
  assert.notEqual(hourKey(new Date('2026-12-02T09:59:00')), hourKey(new Date('2026-12-02T10:00:00')));
});

test('claudeUsage : session (5 h) et semaine, % arrondis et bornés, champs absents tolérés', () => {
  const u = claudeUsage({ five_hour: { utilization: 41.6, resets_at: '2026-12-02T18:00:00Z' }, seven_day: { utilization: 130 } });
  assert.deepEqual(u, { session: { pct: 42, reset: '2026-12-02T18:00:00Z' }, semaine: { pct: 100, reset: null } });
  assert.deepEqual(claudeUsage({}), { session: null, semaine: null });
  assert.deepEqual(claudeUsage(null), { session: null, semaine: null });
});

test('probeList : groupe par regex ancrée, nom forcé, lien Grafana', () => {
  const config = {
    grafana: { url: 'http://g:3000/', probeDashboard: 'bb' },
    probeNames: { 'http://x:7575/': 'Accueil' },
    statusRows: [{ name: 'Réseau', instance: '10\\.0\\.0\\.1' }, { name: 'Accueil', instance: 'http://x:7575/' }],
  };
  const now = [
    { metric: { instance: 'http://x:7575/', service: 'Homarr' }, value: [0, '1'] },
    { metric: { instance: '10.0.0.1', service: 'Routeur' }, value: [0, '0'] },
    { metric: { instance: '10.0.0.10', service: 'Piège' }, value: [0, '1'] },
  ];
  const dur = [{ metric: { instance: '10.0.0.1' }, value: [0, '0.0123'] }];
  const out = probeList(now, dur, [], config, v => v.length);
  assert.deepEqual(out.map(p => [p.group, p.name, p.up, p.ms]),
    [['Réseau', 'Routeur', false, 12], ['Accueil', 'Accueil', true, null], ['Autres', 'Piège', true, null]]);
  assert.equal(out[0].grafana, 'http://g:3000/d/bb/?var-target=10.0.0.1&from=now-24h&to=now');
});
