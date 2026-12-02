# Dépannage

Commencer par les journaux du conteneur :

```bash
docker logs --tail 100 accueil
```

## La page ne s'affiche pas

- `docker compose ps` : le conteneur doit être `Up (healthy)`.
- Teste depuis le serveur : `curl -s http://127.0.0.1:7575/healthz`.
- Si le serveur répond mais pas depuis un autre appareil : pare-feu de l'hôte, ou port publié différent de 7575 (voir `compose.yml`).
- Sur macOS 15 et plus récent, une app qui n'a pas l'autorisation **Réseau local** (Réglages Système › Confidentialité et sécurité) ne voit aucune machine du réseau, même si tout fonctionne.

## Les réglages ne s'enregistrent pas

Le message `EACCES` dans les journaux signifie que le conteneur ne peut pas écrire dans `data/`. L'image corrige les droits au démarrage ; si le dossier est sur un partage réseau (NFS, SMB) qui l'interdit, donne-le à l'UID 1000 :

```bash
sudo chown -R 1000:1000 data
```

## Mot de passe des paramètres oublié

```bash
rm data/auth.json
docker restart accueil
```

Le prochain passage dans les paramètres propose d'en choisir un nouveau. Les autres réglages sont conservés.

Après 5 essais erronés, l'adresse IP est bloquée 15 minutes ; un redémarrage du conteneur lève le blocage.

## Une modification de `config/accueil.json` n'apparaît pas

1. Le fichier n'est lu qu'au démarrage : `docker restart accueil`.
2. Un réglage enregistré depuis la page **l'emporte** sur le fichier (voir [Configuration › Ordre de priorité](configuration.md#ordre-de-priorité)).
3. Vérifie la syntaxe : `python3 -m json.tool config/accueil.json`.

## Graphique CPU ou frise vides

- **Paramètres › Intégrations › Prometheus › Tester** doit répondre avec un nombre de cibles.
- Les valeurs `instance` de `nodes` doivent correspondre **exactement** aux labels de Prometheus : `count by (instance) (node_cpu_seconds_total)`.
- Les `statusRows` sont des regex : `.` doit être échappé (`\\.` en JSON). Teste-les dans Prometheus avec `probe_success{instance=~"…"}`.
- Une case grise veut dire « pas de donnée » : Prometheus ou l'exporteur ne collectait pas à ce moment-là.

## Pas de photo de fond

- **Tester** dans **Intégrations › Unsplash** : un `401` indique une mauvaise clé (il faut l'*Access Key*, pas la *Secret Key*).
- Une limite de 50 requêtes par heure s'applique : trop de clics sur « Autre photo » épuisent le quota pour l'heure.

## To do vide ou en erreur

- **Tester** dans **Intégrations › To do**. Après un refus (401), Accueil attend une heure avant de réessayer : corrige les identifiants puis enregistre, ce qui relance la connexion.
- Vérifie que la synchronisation Things Cloud est active dans l'app Things.
- Zone introuvable : Accueil affiche « Aujourd'hui ». Vérifie le nom de la zone (les emojis et la casse sont ignorés).
- Les tâches récurrentes ne se cochent pas depuis Accueil : c'est une limite du SDK.

## Jauge Claude figée ou en erreur

Le cookie `sessionKey` a expiré ou tu t'es déconnecté de claude.ai dans le navigateur d'origine. Copie un nouveau cookie (voir [Intégrations › Pastille IA](integrations.md#récupérer-le-cookie-claudeai)) et enregistre.

## Avancement : « Not logged in » ou analyse en échec

- Le jeton Claude Code doit venir de `claude setup-token`. Accueil retire les espaces collés par erreur ; si l'erreur persiste, régénère le jeton.
- Dépôt privé : il faut un jeton GitHub avec **Contents** en lecture **sur ce dépôt**.
- Le détail de l'erreur s'affiche dans **Paramètres › Avancement**, dans le détail du projet.
- Pour relancer : bouton **Mettre à jour** du projet, ou `docker kill -s USR2 accueil` pour tous.

## Le navigateur affiche l'ancienne version

Les fichiers de la page sont mis en cache 5 minutes. Recharge la page (Cmd/Ctrl + Maj + R) ou attends quelques minutes.

## Une icône d'app ne s'affiche pas

- Vérifie le nom sur [dashboardicons.com](https://dashboardicons.com/) : certains noms ont des variantes (`home-assistant-alt`, `prometheus-node-exporter`).
- Une icône sur une adresse `http://` de ton réseau est relayée par le serveur : il doit pouvoir la joindre.
