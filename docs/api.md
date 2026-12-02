# API

Le serveur expose une petite API JSON, utilisée par la page elle-même. Elle n'est pas versionnée : elle peut évoluer d'une version à l'autre.

## Règles communes

- Réponses en JSON ; les erreurs ont la forme `{ "error": "message" }`.
- **Écritures** (toutes les routes `POST` sauf `/api/click`) : le corps est en JSON et la requête doit porter les en-têtes `Content-Type: application/json` **et** `X-Accueil: 1`, sinon `403`. Le serveur ne répond jamais aux pré-vols CORS : une page d'un autre site ne peut donc pas les envoyer (protection anti-CSRF).
- Corps limité à 4 Ko, 256 Ko pour `POST /api/settings` (`413` au-delà).
- Routes `/api/settings/*` : session obligatoire (cookie posé par `/login` ou `/setup`), sauf `status`, `setup` et `login`. Sans mot de passe configuré, la session est accordée d'office.

Exemple :

```bash
curl -X POST http://accueil.local:7575/api/todo \
  -H 'Content-Type: application/json' -H 'X-Accueil: 1' \
  -d '{"titre":"Changer le filtre de la VMC"}'
```

## Page d'accueil

| Route | Rôle |
|---|---|
| `GET /api/apps` | catégories, apps, état de disponibilité et favoris |
| `POST /api/click` | compte un clic ; corps en texte brut : l'`id` de l'app |
| `GET /api/health` | séries du graphique CPU, frise et détail des sondes |
| `GET /api/background` | photo de l'heure (adresse, auteur, lieu) |
| `POST /api/background/next` | tire une autre photo (au plus une toutes les 15 s) |
| `GET /api/projects` | avancement des projets suivis et date de la prochaine analyse |
| `GET /api/claude` | état de la pastille IA |
| `GET /healthz` | sonde de santé du conteneur |

## To do

| Route | Corps | Rôle |
|---|---|---|
| `GET /api/todo` | — | tâches de la zone Things affichée, ou de `data/todo.json` |
| `POST /api/todo` | `{ "titre": "…" }` (1 à 200 caractères) | crée une tâche (`201`) |
| `POST /api/todo/complete` | `{ "id": "…" }` | coche une tâche |
| `POST /api/todo/trash` | `{ "id": "…" }` | met une tâche à la corbeille de Things |

Ces routes ne demandent pas de session : comme la page, elles sont ouvertes à quiconque accède à Accueil. Voir [SECURITY.md](../SECURITY.md).

## Paramètres

| Route | Corps | Rôle |
|---|---|---|
| `GET /api/settings/status` | — | `{ configured, open, loggedIn }` : mot de passe défini ? désactivé ? session valide ? |
| `POST /api/settings/setup` | `{ "password": "…" }` ou `{ "open": true }` | premier passage, une seule fois |
| `POST /api/settings/login` | `{ "password": "…" }` | ouvre une session de 12 h |
| `POST /api/settings/logout` | — | ferme la session |
| `GET /api/settings` | — | réglages, état des secrets (jamais leur valeur) |
| `POST /api/settings` | réglages modifiés | valide puis enregistre l'ensemble, ou rien |
| `POST /api/settings/test` | `{ "what": "unsplash" \| "prometheus" \| "things" \| "claude" \| "github" \| "claudecli" }` | teste une intégration avec les valeurs enregistrées |
| `POST /api/settings/projects/analyse` | `{ "repo": "compte/depot" }` | relance l'analyse d'un projet suivi |
| `POST /api/settings/password` | `{ "current": "…", "next": "…" }` | change le mot de passe |
| `POST /api/settings/password-off` | `{ "current": "…" }` | désactive le mot de passe |
| `POST /api/settings/password-on` | `{ "next": "…" }` | réactive un mot de passe |
