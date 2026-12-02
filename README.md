# Accueil

Page d'accueil auto-hébergée pour un homelab : l'heure, l'état de tes serveurs, tes apps, ta liste de tâches et une photo qui change toutes les heures. **Tout se règle depuis la page**, sans éditer de fichier.

![Aperçu d'Accueil](docs/apercu.jpg)

<sub>Données de démonstration. Photo de Prateek Chand Verma sur Unsplash.</sub>

## Fonctionnalités

- **Horloge et date**, avec une intro « Bonjour [prénom] » à l'ouverture.
- **Charge CPU des nœuds** sur 24 h et **frise des sondes** Blackbox (cases de 30 min), lues dans **Prometheus**. Un clic sur la tuile ouvre le détail de chaque sonde, avec un lien vers Grafana.
- **Apps** rangées par catégories, avec recherche (touche `/`), icônes [dashboard-icons](https://github.com/homarr-labs/dashboard-icons) et pastille de disponibilité vérifiée toutes les 60 s.
- **4 favoris** en haut : les plus utilisées sur 30 jours, ou 4 apps choisies.
- **To do** synchronisée avec **Things 3** (lecture, cocher, ajouter, mettre à la corbeille).
- **Avancement** des projets choisis : Claude Code analyse chaque dépôt GitHub une fois par jour.
- **Photo de fond Unsplash**, une par heure, sur le thème de ton choix.
- **Pastille IA** : jauge d'usage de l'abonnement Claude, simple lien vers une autre IA (ChatGPT, Gemini…), ou rien.
- **Mise en page** adaptée à l'iPhone, à la tablette et au grand écran. To do et Avancement en haut ou en bas.

Chaque brique est facultative : sans Prometheus, sans Things ou sans clé Unsplash, la page reste utilisable.

## Démarrage rapide

Prérequis : Docker avec Compose v2.24 ou plus récent.

```bash
git clone https://github.com/eldriic/accueil.git
cd accueil
docker compose up -d --build
```

Ouvre ensuite `http://<ton-serveur>:7575`, puis la **roue crantée** en haut à droite : elle mène à la page `/parametres`.

1. Au premier passage, choisis un mot de passe pour protéger les paramètres, ou continue sans.
2. Ajoute tes apps, ta clé Unsplash, l'adresse de Prometheus, etc.
3. Enregistre avec la barre du bas, puis reviens à l'accueil (« ‹ Accueil »).

Les réglages sont conservés dans `data/`, monté en volume : ils survivent aux mises à jour.

## Paramètres

Une page à part entière : menu des sections à gauche sur grand écran ; sur téléphone, la liste des sections puis une section par écran, comme les Réglages d'iOS. Une seule barre d'enregistrement pour toute la page, qui compte les modifications en cours.

| Section | Ce qu'on y règle |
|---|---|
| Apparence | prénom, animation d'ouverture « Bonjour », position de To do et Avancement (grand écran), pastille IA (usage Claude, lien seul ou masquée), thème des photos et « Autre photo » |
| Apps et favoris | favoris (« les plus utilisées » ou 4 apps choisies) ; catégories et apps : ajouter, modifier, réordonner, déplacer, supprimer |
| Intégrations | clé Unsplash, Prometheus et Grafana, Things (compte, zone affichée, lien), cookie Claude ; un état par intégration |
| Sécurité | activer, changer ou désactiver le mot de passe, se déconnecter, état des secrets (page ou variable d'environnement), protections |
| Avancé | ce qui reste dans le fichier de config (nœuds CPU, frise des sondes) |

Les intégrations ont un bouton **Tester** qui vérifie les valeurs enregistrées.

### Où vont les réglages

| Fichier | Contenu |
|---|---|
| `data/settings.json` (600) | tout ce qui est saisi dans la page |
| `data/auth.json` (600) | empreinte du mot de passe, ou mode sans mot de passe |
| `config/accueil.json` | facultatif : valeurs de départ et réglages avancés |
| `.env` | facultatif : secrets en variables d'environnement |

Ordre de priorité : **page > `config/accueil.json` > `.env`**.

### Réglages avancés

Trois réglages restent dans `config/accueil.json`, car ils dépendent de ta configuration Prometheus : `nodes` (courbes du graphique CPU), `statusRows` (lignes de la frise, une regex sur le label `instance`) et `probeNames` (noms affichés des sondes). Pars de l'exemple :

```bash
cp config/accueil.example.json config/accueil.json
```

## Sécurité

- **Mot de passe** : haché en scrypt. Session par cookie `HttpOnly`, `SameSite=Strict`, limité à `/api/settings`, valable 12 h. Après 5 échecs, l'adresse IP est bloquée 15 minutes.
- **Sans mot de passe** : possible, mais n'importe qui sur ton réseau peut alors modifier les paramètres. Le désactiver demande le mot de passe actuel.
- **Secrets** (clés, identifiants) : jamais renvoyés au navigateur, qui sait seulement s'ils sont configurés. Les retours à la ligne et `;` sont refusés, puisque ces valeurs finissent dans des en-têtes HTTP.
- **Anti-CSRF** : toute écriture exige `Content-Type: application/json` et l'en-tête `X-Accueil: 1`. Le serveur n'accorde jamais de pré-vol CORS.
- **Adresses** : seules les URL en `http(s)` sont acceptées pour les apps (pas de `javascript:`).
- **Mot de passe oublié** : supprimer `data/auth.json` puis redémarrer le conteneur.

Accueil est fait pour un réseau local. Pour y accéder de l'extérieur, place-le derrière un reverse proxy avec authentification (Authelia, Authentik…).

## Intégrations

### Prometheus

Accueil interroge l'API HTTP de Prometheus : `node_cpu_seconds_total` (node_exporter) pour le graphique CPU, `probe_success` et `probe_duration_seconds` (blackbox_exporter) pour la frise et le détail des sondes. Une case grise signifie **pas de donnée**, jamais « tout va bien ».

### Things 3

Things n'a pas d'API publique. Accueil passe par **Things Cloud** grâce au SDK [vanpana/things-ts-sdk](https://github.com/vanpana/things-ts-sdk) (MIT, version figée, seul hôte contacté : `cloud.culturedcode.com`).

- Affiche une **zone** Things (ex. « Perso », sans tenir compte de l'emoji ni de la casse) ou, à défaut, la vue « Aujourd'hui ».
- Écrit seulement ce que le SDK valide. Pas de tâche récurrente : sa case ouvre Things.
- Si le compte est refusé (401), Accueil se met en pause une heure pour ne pas le solliciter en boucle.

### Unsplash

Il faut une clé gratuite : [unsplash.com/oauth/applications](https://unsplash.com/oauth/applications) → *New Application* → *Access Key*. L'API de démo autorise 50 requêtes par heure : Accueil en utilise une par heure, plus le bouton « Autre photo » (au plus une toutes les 15 s).

### Pastille IA

- **Usage Claude** : lit la jauge de l'abonnement (session de 5 h et semaine) via l'endpoint web de claude.ai, qui n'est pas officiel. Il faut le cookie `sessionKey`, qui donne accès à tout le compte : ne le confie qu'à un serveur qui t'appartient.
- **Lien seul** : un bouton vers l'IA de ton choix. Pas de jauge pour ChatGPT, Gemini et les autres, car leurs abonnements n'exposent pas leur usage.

### Avancement

Les projets se choisissent dans **Paramètres → Avancement** : un dépôt GitHub par projet, avec un nom et un objectif facultatifs.

Chaque jour à 9 h (`PROJETS_HEURE` pour changer), Accueil copie chaque dépôt et lance **Claude Code** en CLI (`claude -p`, inclus dans l'image) :

1. Claude déduit la finalité du projet (ou part de l'objectif que tu as écrit), la découpe en jalons pondérés et vérifie dans le code lesquels sont faits.
2. Le pourcentage est calculé à partir des poids (fait = 1, en cours = ½). Les analyses suivantes reprennent les mêmes jalons, pour que le chiffre reste comparable d'un jour à l'autre.
3. Un dépôt sans nouveau commit depuis la veille n'est pas relu : pas d'appel à Claude.

Claude n'a que des outils de lecture (`Read`, `Glob`, `Grep`), sur une copie jetable du dépôt, et ne voit jamais le jeton GitHub. Il faut :

- un jeton d'abonnement créé avec `claude setup-token` (`CLAUDE_CODE_OAUTH_TOKEN`) ;
- pour des dépôts privés, un jeton GitHub « fine-grained » avec *Contents* en lecture seule (`GITHUB_TOKEN`).

Si le serveur était arrêté à 9 h, l'analyse se fait au démarrage suivant. Pour la relancer à la main : `docker kill -s USR2 accueil`. Le résultat est dans `data/projets.json`, l'historique (évolution sur 7 jours) dans `data/projets-historique.json`.

Sans Things, `data/todo.json` sert de liste de tâches en lecture seule :

```json
{ "items": [ { "titre": "Mettre à jour le serveur", "echeance": "2026-12-04", "fait": false } ] }
```

## API

| Route | Rôle |
|---|---|
| `GET /api/apps` | apps, état, favoris |
| `POST /api/click` | compte un clic (favoris automatiques) |
| `GET /api/health` | graphique CPU et frise des sondes |
| `GET /api/background` · `POST /api/background/next` | photo de l'heure · autre photo |
| `GET /api/projects` | avancement (projets suivis et dernière analyse) |
| `GET /api/todo` · `POST /api/todo` · `/complete` · `/trash` | tâches Things |
| `GET /api/claude` | pastille IA |
| `GET /api/settings/status` | configuré ? sans mot de passe ? connecté ? |
| `POST /api/settings/setup` | `{password}` ou `{open: true}`, une seule fois |
| `POST /api/settings/login` · `/logout` | session |
| `GET` · `POST /api/settings` | lire · enregistrer les paramètres |
| `POST /api/settings/test` | `{what: "unsplash" \| "prometheus" \| "things" \| "claude"}` |
| `POST /api/settings/password` · `/password-off` · `/password-on` | changer · désactiver · activer le mot de passe |
| `GET /healthz` | sonde de santé du conteneur |

## Développement

Node.js 22 ou plus récent, une seule dépendance.

```bash
npm ci
npm test      # tests unitaires (node:test)
npm run dev   # http://localhost:3000, avec un faux Things Cloud et une fausse jauge Claude
```

Organisation du code :

| Fichier | Rôle |
|---|---|
| `server.js` | serveur HTTP, routes, Prometheus, Unsplash, sondes |
| `settings.js` | validation des paramètres, mot de passe, sessions |
| `things.js` | Things Cloud (lecture, écritures validées) |
| `lib.js` | logique pure (favoris, frise, usage Claude) |
| `public/` | page (HTML, CSS, JS sans framework ni build) |
| `dev/` | faux services pour le développement |

Après une modification de `public/`, incrémente le paramètre `?v=` dans `public/index.html` : les fichiers statiques sont mis en cache 5 minutes.

## Licence

[MIT](LICENSE)
