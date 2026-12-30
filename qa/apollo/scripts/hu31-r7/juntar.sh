# junta las mediciones por tema, sin cambiar ninguna línea
cd C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/03_Evidencias/HU31/R7-4a63b58
{ echo "== dev 4a63b58 · dos o tres fotos a la vez · API con 1024 MB y 2 CPU"; cat linux-3.log linux-4.log linux-5.log | grep -aE "x[23]," | grep -av webp; echo; cat linux-4-r5.log; } > def259-simultaneas.log
{ echo "== dev 4a63b58 · una API recién iniciada por caso · 1024 MB y 2 CPU"; cat linux-1.log linux-2.log linux-5.log | grep -aE "^(PASA|FALLA)"; } > memoria.log
{ echo "== dev 4a63b58 · 1024 MB y 2 CPU"; cat linux-tiempos.log; grep -a paisaje48 linux-5.log; echo; cat linux-tiempos-r5.log; echo; echo "== dev 4a63b58 · 0,5 CPU, como en infra/cdk/src/stacks.ts"; cat linux-tiempos-05cpu.log; } > def279-tiempos.log
wc -l def259-simultaneas.log memoria.log def279-tiempos.log
