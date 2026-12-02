#!/usr/bin/env node
// Dev et tests seulement : remplace la CLI `claude -p` (CLAUDE_BIN=dev/fake-claude-cli.mjs).
// Lit le prompt sur stdin et renvoie une analyse fixe au format --output-format json.
// FAKE_CLAUDE_COUNT=<fichier> : ajoute une ligne par appel (pour compter les appels).
// FAKE_CLAUDE_FAIL=1 : simule un jeton refusé.
import fs from 'node:fs';

let prompt = '';
for await (const c of process.stdin) prompt += c;
if (process.env.FAKE_CLAUDE_COUNT) fs.appendFileSync(process.env.FAKE_CLAUDE_COUNT, `${process.cwd()}\n`);
if (!process.env.CLAUDE_CODE_OAUTH_TOKEN || process.env.FAKE_CLAUDE_FAIL) {
  console.log(JSON.stringify({ type: 'result', is_error: true, result: 'Invalid API key · Please run /login' }));
  process.exit(1);
}
if (process.argv.includes('--tools') && process.argv[process.argv.indexOf('--tools') + 1] === '') {
  console.log(JSON.stringify({ type: 'result', is_error: false, result: 'OK' }));
  process.exit(0);
}
let readme = '';
try { readme = fs.readFileSync('README.md', 'utf8').split('\n')[0].replace(/^#\s*/, ''); } catch {}
const again = /Analyse précédente/.test(prompt);
console.log(JSON.stringify({
  type: 'result', is_error: false, total_cost_usd: 0.0123,
  structured_output: {
    finalite: `${readme || 'Projet'} : une application utilisable au quotidien, déployée et documentée.`,
    jalons: [
      { titre: 'Structure du projet et outillage', poids: 10, etat: 'fait' },
      { titre: 'Fonctionnalités principales', poids: 30, etat: 'fait' },
      { titre: 'Interface mobile', poids: 20, etat: again ? 'fait' : 'en_cours' },
      { titre: 'Tests automatisés', poids: 15, etat: 'en_cours' },
      { titre: 'Déploiement et documentation', poids: 25, etat: 'a_faire' },
    ],
    resume: 'Le cœur fonctionne ; il reste les tests et la mise en production.',
    prochaine: 'Écrire les tests du parcours principal.',
  },
}));
