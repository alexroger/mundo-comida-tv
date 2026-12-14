#!/bin/bash
set -eu
cd "$(dirname "$0")"
printf 'Contraseña local temporal de 12 caracteres o más: '
read -rs MC_PASSWORD
printf '\n'
export MC_PASSWORD
export MC_HOST=127.0.0.1 MC_HTTPS=0 MC_DATA="$PWD/data"
node app.js
