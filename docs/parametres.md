# Paramètres

La page `/parametres` s'ouvre avec la **roue crantée** de l'accueil. Elle regroupe tous les réglages modifiables sans toucher au serveur.

- Sur **grand écran**, les sections sont dans un menu à gauche.
- Sur **téléphone**, la page affiche la liste des sections, puis une section par écran, comme les Réglages d'iOS.
- Chaque section a son ancre (`/parametres#apps`, `#integrations`…), pratique pour un favori.

Les modifications ne sont pas appliquées au fil de la saisie : une **capsule flottante** apparaît en bas de l'écran avec le nombre de modifications en cours, et le bouton **Enregistrer** les envoie toutes d'un coup. Le serveur valide l'ensemble avant d'écrire quoi que ce soit : en cas d'erreur, rien n'est enregistré et le message indique le champ en cause.

Sommaire :

- [Accès et mot de passe](#accès-et-mot-de-passe)
- [Apparence](#apparence)
- [Apps et favoris](#apps-et-favoris)
- [Avancement](#avancement)
- [Intégrations](#intégrations)
- [Sécurité](#sécurité)
- [Avancé](#avancé)

## Accès et mot de passe

Au **premier passage**, la page propose de choisir un mot de passe (10 caractères au moins) ou de continuer sans. Ensuite :

- avec mot de passe, la page demande de se connecter ; la session dure 12 h et se termine au redémarrage du serveur ;
- sans mot de passe, la pastille « Sans mot de passe » s'affiche en haut et tout le réseau local peut modifier les réglages.

La pastille en haut à droite (« Protégé » ou « Sans mot de passe ») rappelle l'état en permanence. Le lien **‹ Accueil** ramène à la page principale.

## Apparence

### Accueil

| Réglage | Effet |
|---|---|
| Prénom | affiché dans « Bonjour … » à l'ouverture ; vide = « Bonjour » seul |
| Animation d'ouverture | « Bonjour » en grand, puis la page se dévoile. Toujours coupée si l'appareil demande de limiter les animations |

### Disposition

| Réglage | Effet |
|---|---|
| To do et Avancement (grand écran) | **En bas** (par défaut) ou **En haut**. Les boutons « i » (photo) et Paramètres passent du côté opposé. Sur téléphone et tablette, l'ordre reste fixe |
| Pastille IA | **Usage Claude** (jauge de l'abonnement), **Lien seul** (bouton vers l'IA de ton choix : nom et adresse à renseigner) ou **Masquée**. Voir [Intégrations › Pastille IA](integrations.md#pastille-ia) |

### Fond d'écran

- Aperçu de la photo du moment, avec son lieu et son auteur.
- **Autre photo** : en tire une nouvelle tout de suite (une fois toutes les 15 s au plus).
- **Thème des photos** : mots-clés de recherche Unsplash, de préférence en anglais (`landscape`, `mountains`, `ocean`…).

Le bouton reste grisé tant que la clé Unsplash n'est pas configurée dans **Intégrations**.

## Apps et favoris

### Favoris

Les 4 tuiles en haut de l'accueil.

- **Les plus utilisées** : les 4 apps les plus cliquées sur les 30 derniers jours. Les 4 apps choisies dans les listes servent de complément tant qu'il n'y a pas assez de clics.
- **Choisies** : toujours ces 4 apps, dans cet ordre.

### Catégories et apps

Chaque catégorie est un groupe d'apps dans la liste du bas de l'accueil. On peut ajouter, renommer, réordonner (↑ ↓) et supprimer catégories et apps.

Un clic sur une app ouvre son éditeur :

| Champ | Rôle |
|---|---|
| Nom | obligatoire |
| Adresse (URL) | obligatoire, en `http://` ou `https://` ; ouverte dans un nouvel onglet |
| Sous-titre | facultatif, affiché sous le nom (« domotique », « DNS »…) |
| Nom court | facultatif, 20 caractères au plus, utilisé sur la tuile favori quand le nom est trop long |
| Icône | un nom du catalogue [dashboard-icons](https://dashboardicons.com/) (`proxmox`, `jellyfin`, `home-assistant-alt`…) ou l'URL d'une image |
| Catégorie | pour déplacer l'app dans une autre catégorie |
| Vérifier qu'elle répond | pastille verte ou rouge, testée toutes les 60 s ; à couper pour une app qui ne répond pas à une requête simple |
| URL à vérifier, si différente | facultatif : une autre adresse à tester (page de santé, port interne…) |

Notes :

- La vérification accepte les certificats auto-signés : elle teste la disponibilité, pas le TLS.
- Une icône hébergée en `http://` sur ton réseau est relayée par le serveur, pour éviter que le navigateur la bloque.
- L'identifiant interne d'une app est déduit de son nom. Il sert à compter les clics : renommer une app ne remet pas ses statistiques à zéro.

## Avancement

Le bloc **Avancement** de l'accueil affiche le pourcentage d'avancement des projets listés ici (12 au plus). Le fonctionnement est détaillé dans [Intégrations › Avancement](integrations.md#avancement).

### Projets suivis

| Champ | Rôle |
|---|---|
| Dépôt GitHub | `https://github.com/compte/depot` ou `compte/depot` |
| Nom affiché | facultatif ; le nom du dépôt sinon |
| Objectif | facultatif : ce que doit être le projet une fois terminé. Sans objectif, Claude déduit la finalité du README et du code |

Dans le détail d'un projet déjà analysé, tu trouves la finalité retenue, un résumé, la prochaine étape et la liste des jalons (rond plein = fait, demi-rond = en cours, le nombre indique le poids).

Le bouton **Mettre à jour** relance l'analyse de ce projet tout de suite, même sans nouveau commit. Il n'est actif qu'une fois le projet enregistré et quand aucune autre analyse n'est en cours.

### Accès · GitHub et Claude

| Secret | Utilité |
|---|---|
| Jeton GitHub | seulement pour des dépôts privés : jeton « fine-grained » avec *Contents* en lecture seule |
| Jeton Claude Code | obligatoire : créé avec `claude setup-token` sur un ordinateur où Claude Code est installé |

## Intégrations

Chaque intégration affiche un état (« configuré », « à configurer »…) et, quand c'est possible, un bouton **Tester** qui vérifie les valeurs **enregistrées** : enregistre d'abord, puis teste.

| Carte | Réglages |
|---|---|
| Fond d'écran · Unsplash | clé d'accès (Access Key) |
| Supervision · Prometheus et Grafana | adresse de Prometheus ; adresse de Grafana et identifiant du tableau des sondes, pour les liens du détail des sondes |
| To do · Things Cloud | e-mail et mot de passe du compte, zone Things affichée (vide = « Aujourd'hui »), lien du titre « To do » (`things:///…` ou `https://…`) |
| Usage Claude | cookie `sessionKey` de claude.ai, utilisé seulement si la pastille IA est sur « Usage Claude » |

Procédure pour chaque service : [Intégrations](integrations.md).

### Saisir et effacer un secret

- Un secret déjà enregistré n'est **jamais réaffiché** : le champ est vide et indique « Remplacer par une nouvelle valeur ».
- **Effacer** supprime la valeur saisie dans la page. Si la même variable existe dans le `.env` du serveur, c'est elle qui reprend la main.
- Les espaces collés par erreur au milieu d'un jeton sont retirés automatiquement. Les retours à la ligne et les `;` sont refusés.

## Sécurité

| Carte | Contenu |
|---|---|
| Mot de passe des paramètres | changer le mot de passe (l'actuel est demandé), le désactiver ou, s'il est désactivé, en définir un |
| Session | se déconnecter de cet appareil |
| Secrets enregistrés | origine de chaque secret : page, variable d'environnement ou non configuré |
| Protections | rappel des protections actives et de la procédure en cas d'oubli |

**Mot de passe oublié** : supprime `data/auth.json` sur le serveur puis redémarre le conteneur (`docker restart accueil`). Le prochain passage repropose de choisir un mot de passe ; les autres réglages sont conservés.

## Avancé

Résumé des réglages qui restent dans le fichier `config/accueil.json` : nombre de courbes du graphique CPU (`nodes`), nombre de lignes de la frise des services (`statusRows`) et emplacement du fichier. Ils dépendent de ta configuration Prometheus et se modifient dans le fichier, puis `docker restart accueil`. Voir [Configuration](configuration.md#réglages-avancés).
