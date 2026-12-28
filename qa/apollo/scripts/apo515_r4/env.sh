# uso: source env.sh a|b   (a = pruebas del ticket · b = espera real de 5 min; las dos con dev fe3d0d06)
R=C:/Proyectos/APOLO/Apollo-SAAS; export QA_TMP=$R/qa/apollo/_local/apo515-r4/$1 QA_EV=$R/qa/apollo/03_Evidencias/HU19/APO-515_R4-fe3d0d06
if [ "$1" = a ]; then export QA_WEB=http://localhost:5334 QA_API_URL=http://127.0.0.1:3134; else export QA_WEB=http://localhost:5336 QA_API_URL=http://127.0.0.1:3136; fi
PW="node $R/apps/api/node_modules/playwright/cli.js test -c $R/qa/apollo/scripts/apo515_r4/pw.config.cjs"
