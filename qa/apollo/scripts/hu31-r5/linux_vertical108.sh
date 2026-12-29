# CP-1149 · mismo límite que el servidor (1024 MB, sin swap). 250 MB de base = lo que ocupa la API sin fotos
cd "$(dirname "$0")"; export MSYS_NO_PATHCONV=1; D=$(pwd -W)
r(){ docker run --rm --memory=${M:-1024m} --memory-swap=${M:-1024m} --cpus=2 --read-only --tmpfs /tmp -v "$D:/qa:ro" --entrypoint node apollo-apo365-r2:control /qa/lin/prueba.cjs "$@" 250 2>&1; s=$?; [ $s = 137 ] && echo "$1 $2 x$3 $([ $4 = 1 ] && echo con || echo sin) recorte: EL PROCESO SE CAE por falta de memoria (salida 137)"; return 0; }
for c in "previo 108mp-vertical2.jpg 1 1" "nuevo 108mp-vertical2.jpg 1 1" "nuevo 108mp-vertical2.jpg 1 0"; do r $c; done
