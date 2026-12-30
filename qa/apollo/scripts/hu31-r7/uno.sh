cd "$(dirname "$0")"; E=../../03_Evidencias/HU31/R7-4a63b58
bash jest.sh 1 'qa_hu31_api[1-6]'
for m in CP-1122 CP-1123; do node migracion_variantes.cjs $m; echo "$m exit $?"; done > $E/migracion.log 2>&1; grep exit $E/migracion.log
for v in 52a7e7cd 7b0e3f75; do node reparacion.cjs CP-1147 $v; echo "CP-1147 $v exit $?"; done > $E/reparacion.log 2>&1; grep exit $E/reparacion.log
