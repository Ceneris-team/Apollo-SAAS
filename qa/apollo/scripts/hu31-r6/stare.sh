cd C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/03_Evidencias/HU31/R6-b36a01a; G=../../../_local/qa-gen/scripts/jest_stare.mjs
for x in 1 2 7 8 9 cola; do node $G jest-$x.json jest-stare-$x --titulo "APO-147 · HU-31 · R6 · $x" >/dev/null && echo "stare $x"; done
for n in 30 32 34; do node $G reg$n/jest.json reg$n/jest-stare --titulo "HU-$n · regresión de HU-31 R6" >/dev/null && echo "stare reg$n"; done
