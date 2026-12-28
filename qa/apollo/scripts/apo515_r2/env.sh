# uso: source env.sh a|b   (a = dev 184f83e · b = control con la web de la ronda 1)
R=C:/Proyectos/APOLO/Apollo-SAAS; export QA_TMP=$R/qa/apollo/_local/apo515-r2/$1
if [ "$1" = a ]; then export QA_WEB=http://localhost:5334 QA_API_URL=http://127.0.0.1:3134 QA_EV=$R/qa/apollo/03_Evidencias/HU19/APO-515_R2-184f83e2
else export QA_WEB=http://localhost:5336 QA_API_URL=http://127.0.0.1:3136 QA_EV=$QA_TMP/ev; mkdir -p $QA_EV; fi
PW="node $R/apps/api/node_modules/playwright/cli.js test -c $R/qa/apollo/scripts/apo515_r2/pw.config.cjs"
