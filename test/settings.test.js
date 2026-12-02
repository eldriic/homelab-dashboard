import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateGeneral, validateCategories, validateFavorites, validateSecret, effectiveConfig, secretValue, secretStatus,
  hashPassword, verifyPassword, checkNewPassword, createGuard, readCookie, slugify, SettingsError,
} from '../settings.js';

test('validateGeneral : URL http(s) seulement, valeurs par défaut', () => {
  const g = validateGeneral({ name: ' Léa ', prometheusUrl: 'http://10.0.0.2:9090/' });
  assert.equal(g.name, 'Léa');
  assert.equal(g.prometheusUrl, 'http://10.0.0.2:9090');
  assert.equal(g.unsplashQuery, 'landscape');
  assert.equal(g.layout, 'bottom');
  assert.equal(validateGeneral({ layout: 'top' }).layout, 'top');
  assert.equal(validateGeneral({ layout: 'n’importe' }).layout, 'bottom');
  assert.equal(validateGeneral({}).aiProvider, 'claude');
  assert.equal(validateGeneral({}).intro, true);
  assert.equal(validateGeneral({ intro: false }).intro, false);
  assert.equal(validateGeneral({ intro: 'non' }).intro, true);
  assert.equal(effectiveConfig({}, { general: validateGeneral({ intro: false }) }).intro, false);
  assert.equal(effectiveConfig({ intro: false }, {}).intro, false);
  assert.equal(validateGeneral({}).darkBg, false);
  assert.equal(validateGeneral({ darkBg: true }).darkBg, true);
  assert.equal(validateGeneral({ darkBg: 'oui' }).darkBg, false);
  assert.equal(effectiveConfig({}, { general: validateGeneral({ darkBg: true }) }).darkBg, true);
  assert.equal(effectiveConfig({}, {}).darkBg, false);
  assert.equal(validateGeneral({}).darkBgButton, true);
  assert.equal(validateGeneral({ darkBgButton: false }).darkBgButton, false);
  assert.equal(effectiveConfig({}, {}).darkBgButton, true);
  assert.equal(effectiveConfig({}, { general: validateGeneral({ darkBgButton: false }) }).darkBgButton, false);
  assert.deepEqual(Object.values(validateGeneral({ aiProvider: 'link', aiName: 'ChatGPT', aiUrl: 'https://chatgpt.com/' })).slice(-3), ['link', 'ChatGPT', 'https://chatgpt.com/']);
  assert.throws(() => validateGeneral({ aiProvider: 'link', aiName: 'X' }), /obligatoires/);
  assert.throws(() => validateGeneral({ aiProvider: 'link', aiName: 'X', aiUrl: 'javascript:alert(1)' }), /http/);
  assert.throws(() => validateGeneral({ prometheusUrl: 'javascript:alert(1)' }), SettingsError);
  assert.throws(() => validateGeneral({ todoUrl: 'javascript:alert(1)' }), SettingsError);
  assert.equal(validateGeneral({ todoUrl: 'things:///show?id=today' }).todoUrl, 'things:///show?id=today');
  assert.throws(() => validateGeneral({ grafanaProbeDashboard: 'a/../b' }), SettingsError);
});

test('validateCategories : id tirés du nom et uniques, URL obligatoire et sûre', () => {
  const out = validateCategories([{ name: 'Maison', apps: [
    { name: 'Home Assistant', url: 'http://ha.lan:8123' },
    { name: 'Home Assistant', url: 'https://ha2.lan', check: false, icon: 'home-assistant' },
  ] }]);
  assert.deepEqual(out[0].apps.map(a => a.id), ['home-assistant', 'home-assistant-2']);
  assert.equal(out[0].apps[1].check, false);
  assert.equal('check' in out[0].apps[0], false);
  assert.throws(() => validateCategories([{ name: 'X', apps: [{ name: 'a', url: 'javascript:alert(1)' }] }]), /http/);
  assert.throws(() => validateCategories([{ name: 'X', apps: [{ name: 'a', url: '' }] }]), /obligatoire/);
  assert.throws(() => validateCategories([{ name: '', apps: [] }]), /nom obligatoire/);
  assert.throws(() => validateCategories([{ name: 'X', apps: [{ id: 'a', name: 'a', url: 'http://a' }, { id: 'a', name: 'b', url: 'http://b' }] }]), /double/);
  assert.throws(() => validateCategories([{ name: 'X', apps: [{ name: 'a', url: 'http://a', icon: '"><script>' }] }]), /icône/);
});

test('validateFavorites : 4 apps connues au plus', () => {
  assert.deepEqual(validateFavorites({ mode: 'manual', apps: ['a', 'b', 'a'] }, ['a', 'b']), { mode: 'manual', apps: ['a', 'b'] });
  assert.throws(() => validateFavorites({ mode: 'manual', apps: ['z'] }, ['a']), /inconnue/);
  assert.throws(() => validateFavorites({ mode: 'top', apps: [] }, []), /mode/);
  assert.throws(() => validateFavorites({ mode: 'auto', apps: ['a', 'b', 'c', 'd', 'e'] }, ['a', 'b', 'c', 'd', 'e']), /4/);
});

test('validateSecret : pas de retour ligne ni de « ; » (en-têtes HTTP)', () => {
  assert.equal(validateSecret('unsplashKey', ' abc '), 'abc');
  assert.equal(validateSecret('unsplashKey', null), null);
  assert.throws(() => validateSecret('unsplashKey', 'a\r\nX-Evil: 1'), SettingsError);
  assert.throws(() => validateSecret('claudeSessionKey', 'a; other=1'), SettingsError);
  assert.throws(() => validateSecret('autre', 'x'), /inconnu/);
});

test('effectiveConfig : réglages > fichier > environnement', () => {
  const file = { unsplashQuery: 'travel', defaultFavorites: ['a'], categories: [{ name: 'F', apps: [] }], grafana: { url: 'http://g' } };
  const env = { PROMETHEUS_URL: 'http://p:9090/', UNSPLASH_ACCESS_KEY: 'envkey' };
  let c = effectiveConfig(file, {}, env);
  assert.equal(c.prometheusUrl, 'http://p:9090');
  assert.equal(c.unsplashQuery, 'travel');
  assert.deepEqual(c.favorites, { mode: 'auto', apps: ['a'] });
  assert.equal(c.grafana.url, 'http://g');
  c = effectiveConfig(file, { general: { ...c.general, unsplashQuery: 'sea' }, categories: [], favorites: { mode: 'manual', apps: [] } }, env);
  assert.equal(c.unsplashQuery, 'sea');
  assert.deepEqual(c.categories, []);
  assert.equal(c.favorites.mode, 'manual');
  assert.equal(effectiveConfig(null, null, {}).categories.length, 0); // sans fichier de config
  assert.equal(secretValue({ secrets: { unsplashKey: 'page' } }, 'unsplashKey', env), 'page');
  assert.equal(secretValue({}, 'unsplashKey', env), 'envkey');
  assert.deepEqual(secretStatus({ secrets: { thingsEmail: 'x' } }, env),
    { unsplashKey: 'env', thingsEmail: 'settings', thingsPassword: null, claudeSessionKey: null, githubToken: null, claudeOauthToken: null });
});

test('validateSecret : espaces retirés des jetons copiés d’un terminal', () => {
  assert.equal(validateSecret('claudeOauthToken', ' sk-ant-oat01-abc  def\n'), 'sk-ant-oat01-abcdef');
  assert.equal(validateSecret('githubToken', 'github_pat_1 2'), 'github_pat_12');
});

test('mot de passe : scrypt, vérification, longueur minimale', async () => {
  const h = await hashPassword('correct horse battery');
  assert.match(h, /^scrypt\$16384\$8\$1\$/);
  assert.equal(await verifyPassword('correct horse battery', h), true);
  assert.equal(await verifyPassword('mauvais', h), false);
  assert.equal(await verifyPassword('x', 'n’importe quoi'), false);
  assert.throws(() => checkNewPassword('court'), /10/);
});

test('createGuard : sessions qui expirent, blocage après 5 échecs', () => {
  let t = 0;
  const g = createGuard({ ttl: 1000, maxFails: 5, lock: 60_000, now: () => t });
  const tok = g.open();
  assert.equal(g.valid(tok), true);
  assert.equal(g.valid('autre'), false);
  t = 2000;
  assert.equal(g.valid(tok), false);
  for (let i = 0; i < 5; i++) g.failed('1.2.3.4');
  assert.equal(g.locked('1.2.3.4'), true);
  assert.equal(g.locked('5.6.7.8'), false);
  t += 61_000;
  assert.equal(g.locked('1.2.3.4'), false);
});

test('readCookie et slugify', () => {
  assert.equal(readCookie('a=1; accueil_admin=tok; b=2', 'accueil_admin'), 'tok');
  assert.equal(readCookie('', 'accueil_admin'), null);
  assert.equal(slugify('Proxmox (Nœud é)'), 'proxmox-noeud-e');
});
