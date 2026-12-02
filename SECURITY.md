# Sécurité

## Signaler une vulnérabilité

Merci de **ne pas ouvrir d'issue publique**. Utilise le signalement privé de GitHub : onglet **Security › Report a vulnerability** du dépôt.

Indique la version (ou le commit), les étapes pour reproduire et l'impact. Tu recevras une réponse sous 7 jours.

## Modèle de menace

Accueil est conçu pour tourner sur un **réseau local de confiance**, pour un foyer. Il n'est pas prévu pour être exposé directement sur Internet.

| Élément | Protégé par |
|---|---|
| Page d'accueil, To do, compteur de clics | **rien** : accessibles à tout le réseau, comme la page elle-même |
| Paramètres et secrets | mot de passe (scrypt), session de 12 h en cookie `HttpOnly` / `SameSite=Strict` limité à `/api/settings`, `Secure` derrière HTTPS |
| Écritures | en-tête `X-Accueil: 1` + `Content-Type: application/json` obligatoires, aucun pré-vol CORS accordé (anti-CSRF) |
| Connexion | 5 échecs = adresse IP bloquée 15 minutes |
| Secrets | jamais renvoyés au navigateur ; fichiers `data/settings.json` et `data/auth.json` en 600 ; retours à la ligne et `;` refusés |
| Adresses saisies | seules `http://` et `https://` sont acceptées (pas de `javascript:`) |
| Conteneur | processus Node en utilisateur non privilégié `node` |
| Avancement | Claude Code limité aux outils `Read`, `Glob`, `Grep`, sur une copie jetable ; il ne voit pas le jeton GitHub |

Pour un accès depuis l'extérieur, place Accueil derrière un reverse proxy **avec authentification** (Authelia, Authentik…).

## Points d'attention

- **Mode sans mot de passe** : n'importe qui sur le réseau peut modifier les apps (donc les liens) et les secrets.
- **Premier passage** : tant qu'aucun mot de passe n'est choisi, l'écran de création est ouvert à tout le réseau. Choisis-le juste après l'installation.
- **Cookie claude.ai** : il donne accès à tout ton compte claude.ai. Ne le mets que sur un serveur qui t'appartient.
- **Things Cloud** et l'usage claude.ai passent par des **interfaces non officielles**.
- **Sauvegardes** : `data/` et `.env` contiennent des secrets en clair ; chiffre ou protège tes sauvegardes.
- La vérification de disponibilité des apps accepte les certificats auto-signés : elle teste la disponibilité, pas la validité TLS.
