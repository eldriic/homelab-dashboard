# Changelog

Les changements notables d'Accueil. Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/).

## [Non publié]

### Ajouté

- Documentation complète dans `docs/` : installation, paramètres, configuration, intégrations, API, dépannage, développement.
- `SECURITY.md`, `CONTRIBUTING.md` et intégration continue GitHub Actions (tests et construction de l'image).
- Variables d'environnement facultatives documentées dans `.env.example` (`TZ`, `PROJETS_HEURE`, `PROJETS_MODEL`, `CLAUDE_ORG_ID`).

### Modifié

- Page Paramètres : nouvelle présentation sans bandeaux, enregistrement par une capsule flottante.
- Exemple de configuration complété (Grafana, favoris par défaut, options d'affichage).

### Corrigé

- Premier lancement avec Docker : le dossier `data/` créé par Docker appartenait à root et le conteneur ne pouvait pas y écrire. Un entrypoint corrige désormais les droits avant de passer à l'utilisateur `node`.

## [1.0.0] - 2026-12-02

Première version.

- Horloge, intro « Bonjour », photo Unsplash horaire.
- Graphique CPU et frise des sondes Blackbox depuis Prometheus, détail des sondes avec liens Grafana.
- Apps par catégories, recherche, favoris automatiques ou choisis, vérification de disponibilité.
- To do synchronisée avec Things 3 via Things Cloud.
- Avancement des projets par analyse quotidienne de Claude Code.
- Pastille IA : usage Claude, lien seul ou masquée.
- Page Paramètres en 6 sections, protégée par mot de passe.
