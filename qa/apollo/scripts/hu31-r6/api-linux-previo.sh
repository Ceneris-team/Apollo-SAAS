# API completa de dev b36a01a en Linux con el límite del servidor (1024 MB, sin swap). Reemplaza en 3131 a la API local. imagen construida con el Dockerfile del repo
cd "$(dirname "$0")"; export MSYS_NO_PATHCONV=1; R=C:/Proyectos/APOLO/Apollo-SAAS; docker rm -f qa-hu31-1024 >/dev/null 2>&1
U=$(node -p "const u=new URL(require('./secretos.json').run);u.hostname='host.docker.internal';u.href"); S=$(node -p "require('crypto').createHash('sha256').update('hu31'+require('./secretos.json').rol).digest('hex')")
DATABASE_URL="$U" JWT_ACCESS_SECRET="$S" docker run -d --name qa-hu31-1024 --memory=1024m --memory-swap=1024m --cpus=2 --read-only --tmpfs /tmp -p 127.0.0.1:${PUERTO:-3131}:3131 \
 \
 -e DATABASE_URL -e JWT_ACCESS_SECRET -e PORT=3131 -e LOG_LEVEL=warn -e PUBLIC_APP_URL=http://localhost:5331 -e SQS_WORKER_ENABLED=false -e MATERIALES_WORKER=false -e RENDER_WORKER=false -e VIDEO_HLS_WORKER=false -e TRANSCRIBE_WORKER=false -e CERTIFICADOS_WORKER=false -e AWS_REGION=us-east-1 \
 -v C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/_local/hu31-r6/lin/previo.js:/repo/apps/api/dist/juegos/imagenes-banco.js:ro --entrypoint node apollo-qa-hu31-r6:b36a01a dist/main.js
