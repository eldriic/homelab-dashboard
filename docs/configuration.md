# Configuration

Tout ce qui est courant se règle dans la [page Paramètres](parametres.md). Ce guide décrit ce qu'il y a derrière : le fichier de configuration facultatif, les variables d'environnement et les fichiers écrits par Accueil.

- [Ordre de priorité](#ordre-de-priorité)
- [Fichier `config/accueil.json`](#fichier-configaccueiljson)
- [Réglages avancés](#réglages-avancés)
- [Variables d'environnement](#variables-denvironnement)
- [Fichiers de `data/`](#fichiers-de-data)

## Ordre de priorité

Pour chaque réglage, Accueil prend la première valeur trouvée :

1. **la page Paramètres** (`data/settings.json`) ;
2. **le fichier** `config/accueil.json` ;
3. **les variables d'environnement** (`.env`), pour les secrets et l'adresse de Prometheus.

Le fichier sert donc de **valeurs de départ** : dès qu'un réglage est enregistré depuis la page, c'est la page qui compte. Pour revenir à la valeur du fichier, il faut effacer la valeur dans la page (secrets) ou la retirer de `data/settings.json`.

## Fichier `config/accueil.json`

Facultatif. Pars de l'exemple :

```bash
cp config/accueil.example.json config/accueil.json
```

Après modification : `docker restart accueil`. Le fichier est monté en lecture seule et n'est jamais réécrit par Accueil.

### Réglages généraux

| Clé | Type | Défaut | Rôle |
|---|---|---|---|
| `name` | texte | `""` | prénom de l'animation « Bonjour » |
| `intro` | booléen | `true` | animation d'ouverture |
| `layout` | `"bottom"` \| `"top"` | `"bottom"` | position de To do et Avancement sur grand écran |
| `unsplashQuery` | texte | `"landscape"` | thème des photos |
| `prometheusUrl` | URL | `PROMETHEUS_URL` | adresse de Prometheus |
| `grafana.url` | URL | — | adresse de Grafana, pour les liens des sondes |
| `grafana.probeDashboard` | identifiant | — | UID du tableau Grafana des sondes Blackbox |
| `thingsArea` | texte | — | zone Things affichée ; vide = « Aujourd'hui » |
| `todoUrl` | URL | — | lien du titre « To do » (`things:///show?id=today`, `https://…`) |
| `defaultFavorites` | liste d'id | `[]` | 4 apps proposées en favoris tant qu'il n'y a pas assez de clics |
| `categories` | liste | `[]` | catégories et apps de départ (voir ci-dessous) |
| `projects` | liste | `[]` | projets suivis par Avancement : `{ "repo": "compte/depot", "nom": "…", "objectif": "…" }` |

### Apps

```json
{
  "name": "Infrastructure",
  "apps": [
    { "id": "proxmox", "name": "Proxmox", "sub": "hyperviseur", "url": "https://192.168.1.2:8006", "icon": "proxmox" },
    { "id": "routeur", "name": "Routeur", "url": "http://192.168.1.1", "icon": "router", "check": false }
  ]
}
```

| Clé | Obligatoire | Rôle |
|---|---|---|
| `id` | non | minuscules, chiffres et tirets ; déduit du nom si absent. Sert au comptage des clics et aux favoris |
| `name` | oui | nom affiché |
| `url` | oui | adresse `http(s)` ouverte au clic |
| `sub` | non | sous-titre |
| `short` | non | nom court de la tuile favori (20 caractères) |
| `icon` | non | nom [dashboard-icons](https://dashboardicons.com/) ou URL d'image |
| `check` | non | `true` (défaut) : teste `url` ; `false` : pas de pastille ; une URL : teste cette adresse à la place |

## Réglages avancés

Trois réglages n'existent que dans le fichier, car ils dépendent de tes métriques Prometheus.

### `nodes` : courbes du graphique CPU

```json
"nodes": [
  { "instance": "192.168.1.2:9100", "label": "Serveur", "color": "#8fc7ff" }
]
```

`instance` est la valeur exacte du label `instance` des métriques `node_cpu_seconds_total` (node_exporter). La requête calculée est :

```promql
100 * (1 - avg by (instance) (rate(node_cpu_seconds_total{mode="idle",instance=~"<instances>"}[5m])))
```

Pour retrouver tes valeurs : `count by (instance) (node_cpu_seconds_total)` dans Prometheus.

### `statusRows` : lignes de la frise des services

```json
"statusRows": [
  { "name": "Réseau",   "instance": "192\\.168\\.1\\.1|1\\.1\\.1\\.1" },
  { "name": "Services", "instance": "http://192\\.168\\.1\\.10:.*" }
]
```

Chaque ligne regroupe les sondes `probe_success` (blackbox_exporter) dont le label `instance` correspond à l'**expression régulière** `instance`. Une case vaut 30 minutes : elle est verte si toutes les sondes du groupe ont répondu, rouge sinon, grise s'il n'y a **pas de donnée**.

Les points des regex sont échappés (`\\.` en JSON). Les regex sont transmises à Prometheus entre accents graves : n'utilise pas d'accent grave dans la valeur.

### `probeNames` : noms affichés des sondes

```json
"probeNames": { "http://192.168.1.10:8123/": "Home Assistant" }
```

Dans le détail des sondes, remplace l'`instance` brute par un nom lisible.

## Variables d'environnement

À mettre dans `.env` (Docker) ou dans l'environnement du processus. Un modèle commenté est fourni : [`.env.example`](../.env.example).

### Secrets

Tous facultatifs et tous modifiables dans la page, qui l'emporte.

| Variable | Utilité |
|---|---|
| `UNSPLASH_ACCESS_KEY` | photo de fond |
| `PROMETHEUS_URL` | graphique CPU et sondes (pas un secret, mais lu au même endroit) |
| `THINGS_EMAIL` · `THINGS_PASSWORD` | To do (compte Things Cloud) |
| `CLAUDE_SESSION_KEY` | jauge d'usage Claude de la pastille IA |
| `CLAUDE_CODE_OAUTH_TOKEN` | analyse quotidienne d'Avancement |
| `GITHUB_TOKEN` | Avancement, dépôts privés seulement |

### Options

| Variable | Défaut | Rôle |
|---|---|---|
| `TZ` | `Europe/Paris` | fuseau horaire : horloge, heure de l'analyse, vue « Aujourd'hui » de Things |
| `PROJETS_HEURE` | `9` | heure de l'analyse quotidienne (0 à 23) |
| `PROJETS_MODEL` | `sonnet` | modèle utilisé par Claude Code pour l'analyse |
| `CLAUDE_ORG_ID` | détectée | organisation claude.ai à utiliser si le compte en a plusieurs |
| `PORT` | `3000` | port d'écoute **dans** le conteneur (pour changer le port publié, voir [Installation](installation.md#changer-le-port)) |
| `DATA_DIR` | `/data` (`./data` hors Docker) | dossier des données |
| `CONFIG_FILE` | `/config/accueil.json` | fichier de configuration |

## Fichiers de `data/`

| Fichier | Contenu | Sensible |
|---|---|---|
| `settings.json` (600) | tout ce qui est saisi dans la page, secrets compris | **oui** |
| `auth.json` (600) | empreinte scrypt du mot de passe, ou `{ "disabled": true }` | **oui** |
| `clicks.json` | clics par app et par jour ; les favoris automatiques portent sur les 30 derniers jours | non |
| `background.json` | photo de l'heure en cours | non |
| `things-state.json` | état local de la synchronisation Things Cloud | oui (contenu des tâches) |
| `todo.json` | liste de tâches en lecture seule, utilisée quand Things n'est pas configuré | non |
| `projets.json` | dernière analyse de chaque projet | non |
| `projets-historique.json` | historique des pourcentages, pour l'évolution sur 7 jours | non |

Sans Things, tu peux écrire `data/todo.json` à la main :

```json
{ "items": [ { "titre": "Mettre à jour le serveur", "echeance": "2026-12-04", "fait": false } ] }
```

Pour repartir de zéro sans réinstaller : `docker compose down`, supprime le contenu de `data/`, puis `docker compose up -d`.
