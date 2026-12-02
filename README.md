# Accueil

[![Tests](https://github.com/eldriic/homelab-dashboard/actions/workflows/tests.yml/badge.svg)](https://github.com/eldriic/homelab-dashboard/actions/workflows/tests.yml)
[![Licence MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)

Page d'accueil auto-hébergée pour un homelab : l'heure, l'état de tes serveurs, tes apps, ta liste de tâches et une photo qui change toutes les heures. **Tout se règle depuis la page**, sans éditer de fichier.

![Aperçu d'Accueil](docs/apercu.jpg)

<sub>Données de démonstration. Photo de Prateek Chand Verma sur Unsplash.</sub>

## Fonctionnalités

- **Horloge et date**, avec une animation « Bonjour [prénom] » à l'ouverture (désactivable).
- **Charge CPU** des serveurs sur 24 h et **frise des sondes** Blackbox, lues dans Prometheus. Un clic ouvre le détail de chaque sonde, avec un lien vers Grafana.
- **Apps** rangées par catégories, avec recherche (touche `/`), icônes [dashboard-icons](https://github.com/homarr-labs/dashboard-icons) et pastille de disponibilité vérifiée toutes les 60 s.
- **4 favoris** en haut : les plus utilisées sur 30 jours, ou 4 apps choisies.
- **To do** synchronisée avec **Things 3** : lecture, cocher, ajouter, mettre à la corbeille.
- **Avancement** des projets choisis : Claude Code analyse chaque dépôt GitHub une fois par jour.
- **Photo de fond Unsplash**, une par heure, sur le thème de ton choix.
- **Pastille IA** : jauge d'usage de l'abonnement Claude, simple lien vers une autre IA, ou rien.
- **Mise en page** adaptée au téléphone, à la tablette et au grand écran.

Chaque brique est facultative : sans Prometheus, sans Things ou sans clé Unsplash, la page reste utilisable.

## Démarrage rapide

Prérequis : Docker avec Compose v2.24 ou plus récent.

```bash
git clone https://github.com/eldriic/homelab-dashboard.git
cd homelab-dashboard
docker compose up -d --build
```

1. Ouvre `http://<ton-serveur>:7575`, puis la **roue crantée** en haut à droite.
2. Au premier passage, choisis un mot de passe pour protéger les paramètres.
3. Ajoute tes apps, ta clé Unsplash, l'adresse de Prometheus… puis **Enregistrer**.

Les réglages sont conservés dans `data/`, monté en volume : ils survivent aux mises à jour.

## Documentation

| Guide | Contenu |
|---|---|
| [Installation](docs/installation.md) | Docker, sans Docker, reverse proxy, mise à jour, sauvegarde |
| [Paramètres](docs/parametres.md) | la page `/parametres`, section par section |
| [Configuration](docs/configuration.md) | fichier `config/accueil.json`, variables d'environnement, fichiers de `data/` |
| [Intégrations](docs/integrations.md) | Prometheus et Grafana, Unsplash, Things 3, pastille IA, Avancement |
| [API](docs/api.md) | routes HTTP du serveur |
| [Dépannage](docs/depannage.md) | problèmes fréquents et solutions |
| [Développement](docs/developpement.md) | lancer en local, tests, organisation du code |

## Sécurité en bref

- Paramètres protégés par mot de passe (scrypt), session `HttpOnly` / `SameSite=Strict`, blocage après 5 échecs.
- Les secrets (clés, identifiants) ne sont **jamais renvoyés au navigateur**.
- Accueil est conçu pour un **réseau local**. Pour l'exposer sur Internet, place-le derrière un reverse proxy avec authentification.

Détails dans [SECURITY.md](SECURITY.md), qui explique aussi comment signaler une vulnérabilité.

## Contribuer

Les suggestions et corrections sont bienvenues : voir [CONTRIBUTING.md](CONTRIBUTING.md). Historique des versions dans [CHANGELOG.md](CHANGELOG.md).

## Licence

[MIT](LICENSE). Accueil n'est affilié ni à Anthropic, ni à Cultured Code (Things), ni à Unsplash.
