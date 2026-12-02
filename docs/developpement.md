# Développement

## Prérequis

- Node.js 22 ou plus récent
- Aucune base de données, aucun outil de build : le front est en HTML, CSS et JavaScript natifs.

## Lancer en local

```bash
npm ci --ignore-scripts
npm run dev
```

La page est servie sur `http://localhost:3000`. `npm run dev` charge deux faux services, sans aucun appel réseau vers les vrais :

| Fichier | Remplace |
|---|---|
| `dev/fake-things.mjs` | Things Cloud (liste en mémoire) |
| `dev/fake-claude.mjs` | l'usage claude.ai de la pastille IA |
| `dev/fake-claude-cli.mjs` | la CLI `claude -p` d'Avancement, à activer avec `CLAUDE_BIN=dev/fake-claude-cli.mjs` |

Les données vont dans `./data` (ignoré par git). Pour une configuration de départ : `cp config/accueil.example.json config/accueil.json`.

> Si le faux Things Cloud est relancé alors que `data/things-state.json` existe, le SDK signale un état « en avance sur le serveur » : supprime ce fichier.

## Tests

```bash
npm test
```

Tests unitaires avec `node:test`, sans dépendance. Ils tournent aussi dans GitHub Actions à chaque push et pull request, avec une construction de l'image Docker.

| Fichier | Couvre |
|---|---|
| `test/lib.test.js` | favoris, frise, usage Claude, icônes |
| `test/settings.test.js` | validation des réglages, secrets, mot de passe, sessions |
| `test/things.test.js` | Things Cloud contre un faux serveur |
| `test/projets.test.js` | Avancement contre un faux GitHub et une fausse CLI |

## Organisation du code

| Fichier | Rôle |
|---|---|
| `server.js` | serveur HTTP, routes, Prometheus, Unsplash, sondes, icônes |
| `settings.js` | validation des paramètres, mot de passe (scrypt), sessions, anti-bruteforce |
| `things.js` | Things Cloud : lecture et écritures validées |
| `projets.js` | Avancement : copie des dépôts, appel de Claude Code, calcul du pourcentage |
| `lib.js` | logique pure, testée à part (favoris, frise, usage Claude) |
| `public/index.html`, `app.js`, `style.css`, `intro.js` | page d'accueil |
| `public/parametres.html`, `.js`, `.css` | page des paramètres |
| `dev/` | faux services pour le développement et les tests |
| `docker-entrypoint.sh` | correction des droits de `/data`, puis passage à l'utilisateur `node` |

## Conventions

- **Pas de nouvelle dépendance** sans bonne raison : le projet n'en a qu'une, à version figée.
- **Cache du front** : les fichiers de `public/` sont mis en cache 5 minutes. Après une modification, change le paramètre `?v=` des liens dans `public/index.html` et `public/parametres.html`.
- **Secrets** : ne jamais renvoyer une valeur au navigateur, seulement son état (`settings`, `env` ou absent).
- **Écritures** : toute nouvelle route `POST` passe par `jsonBody()` (en-tête `X-Accueil` obligatoire) et, si elle touche aux réglages, par `requireAdmin()`.
- **Interface en français**, textes courts et concrets.
- **Messages de commit** en français, au présent, courts.
