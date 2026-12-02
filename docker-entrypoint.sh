#!/bin/sh
# Démarré en root : rend /data inscriptible par l'utilisateur « node » (Docker crée le dossier
# monté en root s'il n'existe pas sur l'hôte), puis abandonne les droits root.
set -e
if [ "$(id -u)" = "0" ]; then
  mkdir -p "${DATA_DIR:-/data}"
  find "${DATA_DIR:-/data}" \! -user node -exec chown node:node {} +
  exec su-exec node "$@"
fi
exec "$@"
