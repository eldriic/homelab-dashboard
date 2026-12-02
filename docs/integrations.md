# Intégrations

Toutes les intégrations sont facultatives et se configurent dans **Paramètres › Intégrations** (ou **Avancement** pour l'analyse des dépôts). Une intégration non configurée masque simplement le bloc correspondant ou affiche un état vide.

- [Prometheus et Grafana](#prometheus-et-grafana)
- [Unsplash](#unsplash)
- [Things 3](#things-3)
- [Pastille IA](#pastille-ia)
- [Avancement](#avancement)
- [Hôtes contactés](#hôtes-contactés)

## Prometheus et Grafana

### Ce qu'Accueil lit

| Bloc | Métriques | Exporteur |
|---|---|---|
| Graphique CPU (24 h) | `node_cpu_seconds_total` | [node_exporter](https://github.com/prometheus/node_exporter) |
| Frise et détail des sondes | `probe_success`, `probe_duration_seconds` | [blackbox_exporter](https://github.com/prometheus/blackbox_exporter) |

Accueil n'interroge que l'API HTTP de Prometheus (`/api/v1/query` et `/api/v1/query_range`), en lecture, sans authentification. Si ton Prometheus est protégé, place un proxy devant ou donne une adresse accessible depuis le serveur d'Accueil.

### Mise en place

1. Dans **Paramètres › Intégrations**, renseigne l'adresse de Prometheus (ex. `http://192.168.1.20:9090`), enregistre, puis **Tester** : le test compte les cibles `up`.
2. Pour le graphique CPU et la frise, décris tes serveurs et tes groupes de sondes dans `config/accueil.json` (`nodes`, `statusRows`, `probeNames`) : voir [Configuration › Réglages avancés](configuration.md#réglages-avancés).

### Liens vers Grafana

Un clic sur la tuile **Services · 24 h** ouvre le détail des sondes. Si l'adresse de Grafana et l'**UID d'un tableau** de sondes Blackbox sont renseignés, chaque ligne devient un lien :

```text
<grafana>/d/<uid>/?var-target=<instance>&from=now-24h&to=now
```

Le tableau doit donc avoir une variable `target` qui filtre sur l'`instance` de la sonde, comme le tableau communautaire *Prometheus Blackbox Exporter* (ID 7587). L'UID se lit dans l'adresse du tableau : `/d/<uid>/…`.

### Lire la frise

- **Vert** : toutes les sondes du groupe ont répondu sur la demi-heure.
- **Rouge** : au moins une sonde en échec.
- **Gris** : aucune donnée. Ce n'est **pas** un signe de bonne santé : Prometheus, l'exporteur ou la machine qui les héberge était peut-être arrêté.

## Unsplash

1. Crée un compte développeur sur [unsplash.com/developers](https://unsplash.com/developers).
2. Va dans [unsplash.com/oauth/applications](https://unsplash.com/oauth/applications) › **New Application**, accepte les conditions, puis copie l'**Access Key** (pas la Secret Key).
3. Colle-la dans **Paramètres › Intégrations › Fond d'écran**, enregistre, puis **Tester**.

L'application de démonstration d'Unsplash autorise 50 requêtes par heure. Accueil en utilise une par heure, plus le bouton « Autre photo » (au plus une toutes les 15 secondes). Le crédit de l'auteur s'affiche avec le bouton « i », comme le demandent les conditions d'Unsplash.

## Things 3

Things n'a pas d'API publique. Accueil passe par **Things Cloud**, le service de synchronisation de Things, grâce au SDK open source [vanpana/things-ts-sdk](https://github.com/vanpana/things-ts-sdk) (MIT, version figée). C'est une méthode **non officielle** : un changement côté Cultured Code peut la casser.

### Mise en place

1. Dans Things (iPhone, iPad ou Mac) : **Réglages › Things Cloud**, active la synchronisation et crée un compte si besoin.
2. Dans **Paramètres › Intégrations › To do**, saisis l'e-mail et le mot de passe du compte, enregistre, puis **Tester**.
3. Facultatif : **Zone Things affichée**, le nom d'une zone (ex. « Perso »). La comparaison ignore les emojis et la casse. Vide ou introuvable = vue « Aujourd'hui ».
4. Facultatif : **Lien du titre « To do »**, par exemple `things:///show?id=today`.

### Ce que fait Accueil

| Action | Détail |
|---|---|
| Afficher | les tâches de la zone choisie, ou d'« Aujourd'hui » |
| Ajouter | la tâche est créée dans la zone affichée |
| Cocher | marque la tâche comme terminée |
| Corbeille | envoie la tâche dans la corbeille de Things, d'où elle se récupère ; depuis la fenêtre « To do » uniquement |

Les tâches **récurrentes** ne peuvent pas être modifiées par le SDK : leur case ouvre Things.

Si Things Cloud refuse le compte (401), Accueil se met en pause une heure pour ne pas solliciter le compte en boucle. Le mot de passe est envoyé uniquement à `cloud.culturedcode.com`.

## Pastille IA

Réglée dans **Paramètres › Apparence › Disposition**.

| Mode | Affichage | Prérequis |
|---|---|---|
| Usage Claude | jauge de l'abonnement claude.ai : session de 5 h et semaine. Un clic ouvre une nouvelle discussion | cookie `sessionKey` |
| Lien seul | bouton vers l'IA de ton choix (ChatGPT, Gemini…) | nom et adresse |
| Masquée | rien | — |

Il n'y a pas de jauge pour les autres IA : leurs abonnements n'exposent pas leur usage.

### Récupérer le cookie claude.ai

> **Attention :** ce cookie donne accès à **tout ton compte claude.ai**. Ne le confie qu'à un serveur qui t'appartient. L'endpoint utilisé (`/api/organizations/<org>/usage`) est celui de l'interface web : il n'est pas documenté et peut changer.

1. Connecte-toi à [claude.ai](https://claude.ai) dans ton navigateur.
2. Ouvre les outils de développement › **Application** (Chrome) ou **Stockage** (Firefox, Safari) › **Cookies** › `https://claude.ai`.
3. Copie la valeur du cookie `sessionKey`.
4. Colle-la dans **Paramètres › Intégrations › Usage Claude**, enregistre, puis **Tester**.

Le cookie expire au bout de quelques semaines, ou dès que tu te déconnectes de claude.ai dans ce navigateur : la jauge se fige alors et l'état passe en erreur. Il suffit d'en recopier un nouveau. Après un refus (401 ou 403), Accueil attend une heure avant de réessayer. Les données sont mises en cache 2 minutes.

## Avancement

Le bloc **Avancement** montre où en sont tes projets, en pourcentage, avec leur évolution sur 7 jours. Les projets se choisissent dans **Paramètres › Avancement** (12 au plus) : voir [Paramètres › Avancement](parametres.md#avancement).

### Fonctionnement

Chaque jour à 9 h (`PROJETS_HEURE` pour changer), pour chaque projet :

1. Accueil demande à GitHub le dernier commit de la branche par défaut. **S'il n'a pas changé depuis la dernière analyse, rien n'est relu** et aucun appel à Claude n'est fait.
2. Sinon, il fait une copie superficielle du dépôt dans un dossier temporaire.
3. Il lance **Claude Code** en mode non interactif (`claude -p`), avec seulement les outils de lecture `Read`, `Glob` et `Grep`, et une réponse contrainte par un schéma JSON.
4. Claude déduit la finalité du projet (ou part de l'objectif que tu as écrit), la découpe en 5 à 12 **jalons pondérés**, et vérifie dans le code lesquels sont faits.
5. Le pourcentage est **calculé par Accueil** à partir des poids (fait = 1, en cours = ½). Les analyses suivantes reprennent les mêmes jalons, pour que le chiffre reste comparable d'un jour à l'autre.
6. La copie du dépôt est supprimée.

Si le serveur était arrêté à l'heure prévue, l'analyse se fait au démarrage suivant. Pour un projet précis, le bouton **Mettre à jour** dans son détail relance l'analyse tout de suite. Pour tout relancer :

```bash
docker kill -s USR2 accueil
```

### Jetons nécessaires

| Jeton | Obligatoire | Comment l'obtenir |
|---|---|---|
| Jeton Claude Code (`CLAUDE_CODE_OAUTH_TOKEN`) | oui | sur un ordinateur où Claude Code est installé : `claude setup-token`. L'analyse est décomptée de ton abonnement Claude |
| Jeton GitHub (`GITHUB_TOKEN`) | dépôts privés seulement | [GitHub › Settings › Fine-grained tokens](https://github.com/settings/personal-access-tokens/new) : accès aux dépôts suivis, permission **Contents** en lecture seule |

### Sécurité

- Claude ne voit **jamais** le jeton GitHub : la copie du dépôt est faite par Accueil, avant de lancer Claude.
- Claude n'a que des outils de lecture, sur une copie jetable : il ne peut ni modifier le dépôt, ni exécuter de commande.
- Le contenu de tes dépôts est envoyé à Anthropic pour l'analyse, selon les conditions de ton abonnement.

## Hôtes contactés

Accueil ne contacte que les services que tu configures :

| Hôte | Quand |
|---|---|
| ton Prometheus | graphique CPU et sondes |
| les adresses de tes apps | vérification de disponibilité, icônes en `http://` |
| `api.unsplash.com`, `images.unsplash.com` | photo de fond (l'image est chargée par le navigateur) |
| `cdn.jsdelivr.net` | icônes dashboard-icons (chargées par le navigateur) |
| `cloud.culturedcode.com` | Things |
| `claude.ai` | jauge d'usage Claude |
| `api.github.com`, `github.com` | Avancement |
| `api.anthropic.com` | Avancement, via Claude Code |

Aucune télémétrie, aucune statistique d'usage n'est envoyée.
