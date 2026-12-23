R=C:/Proyectos/APOLO/Apollo-SAAS; E=$R/qa/apollo/03_Evidencias/HU31/R1-9641444; H=$R/qa/apollo/_local/hu31; . $H/rls.env
J="node --experimental-vm-modules node_modules/jest/bin/jest.js"
p(){ n=$1; shift; s=$(date +%s); "$@" > $E/$n.log 2>&1; c=$?; echo "$n exit=$c $(( $(date +%s)-s ))s" >> $H/reg.estado; }
: > $H/reg.estado
cd $R/apps/api
p reg-api-jest node node_modules/jest/bin/jest.js --maxWorkers=6 --json --outputFile=$E/reg-api-jest.json &
p reg-api-node node --test scripts/inspeccionar-material.test.cjs scripts/inspeccion-por-partes.test.cjs scripts/renderizar-diapositivas.test.mjs scripts/checksums-migraciones.test.cjs &
p reg-lint-api node node_modules/eslint/bin/eslint.js src test --config ../../eslint.config.mjs &
DATABASE_URL="$A1" RLS_TEST_DATABASE_URL="$R1" p reg-rls-a $J --runInBand --testRegex='(juegos|capacitaciones).*rls.integration.test.ts' --json --outputFile=$E/reg-rls-a.json &
DATABASE_URL="$A2" RLS_TEST_DATABASE_URL="$R2" p reg-rls-b $J --runInBand --testRegex='(certificados|prisma|verificacion-identidad)/.*rls.integration.test.ts' --json --outputFile=$E/reg-rls-b.json &
cd $R/apps/client
p reg-cliente node node_modules/vitest/vitest.mjs run src --testTimeout=20000 --maxWorkers=5 &
p reg-lint-cliente node ../../node_modules/eslint/bin/eslint.js src --config ../../eslint.config.mjs &
cd $R/packages/schemas; p reg-schemas node --test dist/schemas.test.js dist/salidas-ia.test.js &
cd $R/packages/game-templates; p reg-game-templates node --test dist/game-templates.test.js &
wait; echo FIN >> $H/reg.estado
