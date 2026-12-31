#!/bin/sh
# uso: jest.sh <suite> <QA_K> → JSON en _local/hu73 y jest-stare en evidencias
D=$(cd "$(dirname "$0")/../../../.." && pwd -W); EV="$D/qa/apollo/03_Evidencias/HU73/${QA_RONDA:-R2-5190953c}"
cd "$D/apps/api" && QA_SUITE=$1 QA_K=$2 node node_modules/jest/bin/jest.js -c "$D/qa/apollo/_local/hu73-r2/jest.config.cjs" --json --outputFile="$D/qa/apollo/_local/hu73-r2/out/jest-$1.json" > "$D/qa/apollo/_local/hu73-r2/out/jest-$1.log" 2>&1; R=$?
node /c/Users/Elliot/AppData/Local/qa-tools/jest-stare/node_modules/jest-stare/bin/jest-stare.js "$D/qa/apollo/_local/hu73-r2/out/jest-$1.json" "$EV/jest-stare-$1" >/dev/null 2>&1; exit $R
