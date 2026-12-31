#!/bin/sh
# Antes: copiar regresion/*.ts a apps/api/test-qa73/ (se borra al terminar).
# QA HU-73: regresion.sh <base> <nombre> <patrón>. Specs QA de HU-01, 02, 08, 10, 11 y HT-07 sobre el commit probado. Adaptados al código actual: base, credencial, RUC con dígito verificador, DNI del administrador, SVG con entidades (ahora se rechaza), simulacro de Prisma y 3 textos de validación de HU-08 (mismo código 400).
D=$(cd "$(dirname "$0")/../../../.." && pwd -W); cd "$D/apps/api"; B="$D/qa/apollo/_local/base/hu73r2_$1.json"
echo '{"moduleFileExtensions":["js","json","ts"],"rootDir":".","testEnvironment":"node","testRegex":".e2e-spec.ts$","transform":{"^.+\\.(t|j)s$":["ts-jest",{"diagnostics":false,"isolatedModules":true}]},"moduleNameMapper":{"^(\\.{1,2}/.*)\\.js$":"$1"}}' > "test-qa73/jest-$2.json"
export DATABASE_URL=$(node -p "require('$B').admin") QA_CLAVE=$(node -p "require('$B').clave") APO49_FIXTURE_PASSWORD=$(node -p "require('crypto').randomUUID()+'Aa1'") JWT_ACCESS_SECRET=$(node -p "require('crypto').randomBytes(32).toString('hex')")
node --experimental-vm-modules node_modules/jest/bin/jest.js --config "test-qa73/jest-$2.json" --testPathPatterns "$3" --runInBand --testTimeout=30000 --forceExit --json --outputFile="$D/qa/apollo/_local/hu73-r2/out/jest-reg-$2.json" > "$D/qa/apollo/_local/hu73-r2/out/jest-reg-$2.log" 2>&1
echo "$2 exit $?"
