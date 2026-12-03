$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$qa = $PSScriptRoot
$image = 'apollo-apo365-r2:control'
$net = 'apo365-r2-net'
$db = 'postgresql://apollo_runtime:apo365_qa_runtime@db:5432/apollo'
$s3Address = docker inspect apo365-r2-s3-sse --format '{{(index .NetworkSettings.Networks "apo365-r2-net").IPAddress}}'
$integration = @('--network', $net, '-e', 'AWS_REGION=us-east-1', '-e', 'AWS_ACCESS_KEY_ID=qa-example', '-e', 'AWS_SECRET_ACCESS_KEY=qa-example', '-e', 'AWS_EC2_METADATA_DISABLED=true', '-e', "AWS_ENDPOINT_URL_S3=http://${s3Address}:8333", '-e', 'AWS_ENDPOINT_URL_SQS=http://sqs:9324', '-e', 'S3_MATERIALES_BUCKET=apo365-materiales', '-e', 'S3_BUCKET=apo365-uploads', '-e', "DATABASE_URL=$db")
$volume = "type=bind,source=$qa,target=/qa"
if (!(Test-Path "$qa/prisma-migrate.txt")) { docker run --rm --network $net -e DATABASE_URL=postgresql://apollo:apollo_qa@db:5432/apollo -e APP_DB_USER=apollo_runtime -e APP_DB_PASSWORD=apo365_qa_runtime apollo-apo365-r2:control-migrate 2>&1 | Tee-Object -FilePath "$qa/prisma-migrate.txt" }
docker run --rm @integration --mount "$volume,readonly" $image node /qa/retest-apo365.cjs init 2>&1 | Tee-Object -FilePath "$qa/servicios.txt"
docker run --rm --network none $image sh -ec 'id; printf "DISPLAY=%s\n" "$DISPLAY"; "$SOFFICE_PATH" --headless --version; fc-match Carlito; fc-match Caladea; fc-match "Liberation Sans"; test -f scripts/renderizar-diapositivas.mjs' 2>&1 | Tee-Object -FilePath "$qa/libreoffice-headless.txt"
docker run -d --name apo365-r2-worker @integration --cpus 0.5 --memory 1024m -e SQS_WORKER_ENABLED=true -e MATERIALES_WORKER=true -e RENDER_WORKER=true -e SQS_QUEUE_URL=http://sqs:9324/000000000000/apo365-r2 $image node dist/worker.js | Out-Null
try {
  docker exec -d apo365-r2-worker sh -c 'i=0; while [ "$i" -lt 240 ]; do for f in /tmp/apollo-render-*/salida/pdf/original.pdf; do if [ -s "$f" ] && tail -c 128 "$f" | grep -q "%%EOF"; then cp "$f" /tmp/qa-intermedio.pdf; exit 0; fi; done; sleep 1; i=$((i+1)); done'
  docker inspect apo365-r2-worker --format 'image={{.Image}} command={{json .Config.Cmd}} cpu={{.HostConfig.NanoCpus}} mem={{.HostConfig.Memory}}' | Set-Content "$qa/worker-runtime.txt"
  docker exec apo365-r2-worker node -e 'console.log(JSON.stringify(Object.fromEntries(["S3_MATERIALES_BUCKET","S3_BUCKET","MATERIALES_WORKER","RENDER_WORKER","SQS_WORKER_ENABLED"].map(k=>[k,process.env[k]]))))' | Add-Content "$qa/worker-runtime.txt"
  docker run --rm @integration --mount $volume $image node /qa/retest-apo365.cjs 2>&1 | Tee-Object -FilePath "$qa/medicion-ppt50.txt"
  docker cp apo365-r2-worker:/tmp/qa-intermedio.pdf "$qa/ppt50-intermedio.pdf"
} finally {
  docker logs apo365-r2-worker 2>&1 | Tee-Object -FilePath "$qa/worker-arranque.txt"
}

