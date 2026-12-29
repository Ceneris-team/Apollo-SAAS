# QA HU-50 R3 · en paralelo: Jest de impacto, aislamiento (base y rol propios), prueba del dev sin el arreglo y vitest de las pantallas.
R=$(cd "$(dirname "$0")/../../../.." && pwd -W); EV=$R/qa/apollo/03_Evidencias/HU50/R3-e6208538; L=$R/qa/apollo/_local/hu50-r3; cd $R/apps/api
P='docker exec apollo-qa-db psql -U apollo -At'; K=$(node -p "require('crypto').randomBytes(12).toString('hex')")
B="$(grep ^DATABASE_URL .env | cut -d= -f2- | tr -d "\"'\r")"; A="$(echo "$B" | sed -E 's#/apollo(\?|$)#/apollo_hu50r3_rls\1#')"
case "$A" in *apollo_hu50r3_rls*) ;; *) echo "URL inesperada"; exit 1;; esac
t(){ n=$1; shift; s=$SECONDS; "$@" > $EV/$n.txt 2>&1; echo "$n exit $? $((SECONDS-s))s"; }
rls(){ $P -d postgres -c "CREATE DATABASE apollo_hu50r3_rls" -c "CREATE ROLE qa_rls_hu50r3 LOGIN PASSWORD '$K' NOBYPASSRLS" >/dev/null
 DATABASE_URL="$A" node_modules/.bin/prisma migrate deploy 2>&1 | tail -2
 $P -d apollo_hu50r3_rls -c "GRANT USAGE ON SCHEMA public TO qa_rls_hu50r3" -c "GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO qa_rls_hu50r3" -c "GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO qa_rls_hu50r3" >/dev/null
 export RLS_TEST_DATABASE_URL="postgresql://qa_rls_hu50r3:$K@127.0.0.1:5434/apollo_hu50r3_rls?schema=public"; export DATABASE_URL="$RLS_TEST_DATABASE_URL"
 J="node --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand --testRegex=rls.integration.test.ts"
 $J --json --outputFile=$EV/regresion-rls-jest.json; r=$?
 # La misma prueba del dev con el reporte anterior al arreglo (57afcf7d), sin tocar el código: solo cambia el módulo que resuelve Jest.
 git show 57afcf7d:apps/api/src/espacios/reportes-formacion.ts | sed "s#'\.\./#'$R/apps/api/src/#" > $L/reportes-sin-arreglo.ts
 node -e "const c=require('./package.json').jest;c.rootDir='$R/apps/api/src';c.testRegex='matriz-puestos.rls.integration.test.ts';c.transform={'^.+\\\\.(t|j)s\$':['ts-jest',{diagnostics:false,tsconfig:'$R/apps/api/tsconfig.json'}]};c.moduleNameMapper={'espacios/reportes-formacion\$':'$L/reportes-sin-arreglo.ts',...c.moduleNameMapper};require('fs').writeFileSync('$L/jest-mutante.json',JSON.stringify(c))"
 node --experimental-vm-modules node_modules/jest/bin/jest.js --runInBand --config $L/jest-mutante.json > $EV/prueba-dev-sin-arreglo.txt 2>&1; echo "prueba del dev sin el arreglo: exit $? (se espera 1)"
 $P -d postgres -c "DROP DATABASE apollo_hu50r3_rls WITH (FORCE)" -c "DROP ROLE qa_rls_hu50r3" >/dev/null; return $r; }
t regresion-rls-consola rls &
t regresion-jest-consola node --experimental-vm-modules node_modules/jest/bin/jest.js --maxWorkers=3 --json --outputFile=$EV/regresion-jest.json src/espacios src/mis-capacitaciones src/capacitaciones/asignaciones src/usuarios &
(cd ../client; t regresion-vitest-cliente node_modules/.bin/vitest run src/features/trabajador src/features/espacios src/features/admin/usuarios src/features/admin/capacitaciones/MatrizPuestosPage.test.tsx) &
wait
