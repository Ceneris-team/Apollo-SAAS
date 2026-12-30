# mediciones finales con el equipo libre
cd C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/_local/hu31-r6; E=../../03_Evidencias/HU31/R6-b36a01a
node nuevas_paisaje.cjs
echo "== dev b36a01a, foto con aspecto real" > $E/linux-5.log; node linux_r6.cjs 3141 paisaje47x2 paisajewebp48 vertical48x3 >> $E/linux-5.log 2>&1
node linux_r6.cjs 3141 vertical108 vertical108 vertical108 >> $E/linux-5.log 2>&1; cat $E/linux-5.log
node arrancar.cjs; for i in $(seq 80); do curl -sf -o /dev/null http://127.0.0.1:3131/api/ && break; sleep .5; done
bash jest.sh cola qa_hu31_cola; grep -aE '^ +(A \[|A \{|\{"s"|108mp)' $E/jest-cola.log; bash jest.sh 9 qa_hu31_api9
node -e "for(const p of Object.values(require('./pids.json')))try{process.kill(p)}catch{}"; bash juntar.sh; echo FIN2
