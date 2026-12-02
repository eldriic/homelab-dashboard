# Contribuer

Merci de l'intérêt porté à Accueil.

## Signaler un problème

Ouvre une [issue](https://github.com/eldriic/homelab-dashboard/issues) avec :

- la version (commit ou date de mise à jour) et le mode d'installation (Docker ou non) ;
- ce que tu attendais et ce qui s'est passé ;
- les lignes utiles de `docker logs accueil`.

**Retire toute donnée personnelle** : clés, cookies, adresses publiques, contenu de `data/`. Pour une faille de sécurité, suis [SECURITY.md](SECURITY.md) plutôt qu'une issue.

## Proposer une modification

1. Ouvre d'abord une issue pour une nouveauté importante, afin d'en discuter.
2. Crée une branche depuis `main`.
3. Respecte les [conventions du projet](docs/developpement.md#conventions).
4. Vérifie que `npm test` passe et, pour une modification visuelle, teste sur téléphone (390 px de large) et sur grand écran.
5. Mets à jour la documentation (`README.md`, `docs/`) et le [CHANGELOG](CHANGELOG.md).
6. Ouvre une pull request qui explique le pourquoi du changement.

En contribuant, tu acceptes que ta contribution soit publiée sous [licence MIT](LICENSE).
