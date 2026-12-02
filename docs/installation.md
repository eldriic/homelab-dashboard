# Installation

- [Avec Docker (recommandé)](#avec-docker-recommandé)
- [Sans Docker](#sans-docker)
- [Changer le port](#changer-le-port)
- [Derrière un reverse proxy](#derrière-un-reverse-proxy)
- [Mettre à jour](#mettre-à-jour)
- [Sauvegarder et restaurer](#sauvegarder-et-restaurer)
- [Désinstaller](#désinstaller)

## Avec Docker (recommandé)

Prérequis : Docker et **Compose v2.24 ou plus récent** (pour le `.env` facultatif). Vérifie avec `docker compose version`.

```bash
git clone https://github.com/eldriic/homelab-dashboard.git
cd homelab-dashboard
docker compose up -d --build
```

La page est servie sur le port **7575** : `http://<ton-serveur>:7575`.

L'image contient Node.js 22, la seule dépendance npm (version figée), `git` et Claude Code en CLI (utilisés seulement par [Avancement](integrations.md#avancement)). Le conteneur tourne avec l'utilisateur non privilégié `node` et expose une sonde de santé (`/healthz`).

Deux dossiers sont montés depuis l'hôte :

| Dossier | Monté en | Rôle |
|---|---|---|
| `config/` | `/config`, lecture seule | `accueil.json` facultatif, voir [Configuration](configuration.md) |
| `data/` | `/data` | tout ce qu'Accueil écrit : réglages, mot de passe, clics, analyses… |

### Premier lancement

1. Ouvre la page, puis la **roue crantée** en haut à droite : elle mène à `/parametres`.
2. Choisis un **mot de passe** (10 caractères au moins). Tu peux aussi continuer sans, mais n'importe qui sur ton réseau pourra alors modifier les réglages.
3. Renseigne ce qui t'intéresse, puis clique sur **Enregistrer** (la capsule en bas de l'écran apparaît dès qu'il y a une modification).

Le guide [Paramètres](parametres.md) décrit chaque réglage.

> **Important :** tant que le mot de passe n'est pas choisi, l'écran de premier passage est accessible à tout ton réseau. Fais-le juste après l'installation.

### Secrets en variables d'environnement (facultatif)

Les clés et identifiants se saisissent normalement dans la page. Si tu préfères les garder hors de `data/`, mets-les dans un fichier `.env` à côté de `compose.yml` :

```bash
cp .env.example .env
chmod 600 .env
```

Une valeur saisie dans la page l'emporte toujours sur celle du `.env`. Liste complète : [Configuration › Variables d'environnement](configuration.md#variables-denvironnement).

> Si une valeur contient un `$`, mets-la entre apostrophes dans le `.env` (`THINGS_PASSWORD='a$b'`), sinon Compose tente de l'interpréter comme une variable.

## Sans Docker

Prérequis : **Node.js 22** ou plus récent. Pour Avancement, il faut aussi `git` et Claude Code (`npm install -g @anthropic-ai/claude-code`) dans le `PATH`.

```bash
git clone https://github.com/eldriic/homelab-dashboard.git
cd homelab-dashboard
npm ci --omit=dev --ignore-scripts
PORT=7575 node server.js
```

Sans variable, les données vont dans `./data` et la configuration est lue dans `./config/accueil.json`. Pour d'autres emplacements, utilise `DATA_DIR` et `CONFIG_FILE`.

Exemple de service systemd :

```ini
# /etc/systemd/system/accueil.service
[Unit]
Description=Accueil
After=network-online.target

[Service]
User=accueil
WorkingDirectory=/opt/accueil
Environment=PORT=7575 DATA_DIR=/var/lib/accueil
EnvironmentFile=-/opt/accueil/.env
ExecStart=/usr/bin/node server.js
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

## Changer le port

Dans `compose.yml`, modifie la partie gauche de `ports` (le port interne reste 3000) :

```yaml
    ports:
      - "8080:3000"
```

Puis `docker compose up -d`.

## Derrière un reverse proxy

Accueil est conçu pour un réseau local. Pour y accéder depuis l'extérieur, ne publie pas le port directement : place-le derrière un reverse proxy **avec authentification** (Authelia, Authentik, l'accès Cloudflare…).

Exemple avec Caddy :

```caddyfile
accueil.example.com {
	forward_auth authelia:9091 {
		uri /api/authz/forward-auth
		copy_headers Remote-User Remote-Groups
	}
	reverse_proxy accueil-host:7575
}
```

Aucun réglage n'est nécessaire côté Accueil : les cookies de session sont limités à `/api/settings` et fonctionnent en HTTP comme en HTTPS.

## Mettre à jour

```bash
cd homelab-dashboard
git pull
docker compose up -d --build
```

`data/`, `config/accueil.json` et `.env` ne sont pas suivis par git : une mise à jour ne les touche pas. Consulte le [CHANGELOG](../CHANGELOG.md) avant une mise à jour majeure.

Le navigateur garde les fichiers de la page en cache 5 minutes : si l'affichage paraît inchangé, recharge la page.

## Sauvegarder et restaurer

Tout l'état d'Accueil tient dans trois emplacements :

```bash
tar czf accueil-sauvegarde.tgz data/ config/accueil.json .env 2>/dev/null
```

`data/settings.json`, `data/auth.json` et `.env` contiennent des secrets : protège l'archive en conséquence.

Pour restaurer, extrais l'archive dans le dossier du dépôt, puis `docker compose up -d`.

## Désinstaller

```bash
docker compose down
docker image rm accueil:local
```

Supprime ensuite le dossier du dépôt (et donc `data/`) si tu ne veux rien garder.
