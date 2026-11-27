param(
    [Parameter(Mandatory)]
    [string] $Worktree,
    [ValidateSet('Migracion', 'Rendimiento')]
    [string] $Modo
)

$ErrorActionPreference = 'Stop'
$contenedor = 'apollo-qa-apo49-453c05a'

function Ejecutar-Sql {
    param([string] $Base, [string] $Sql)
    docker exec $contenedor psql -X -U apollo49 -d $Base -v ON_ERROR_STOP=1 -c $Sql
    if ($LASTEXITCODE -ne 0) { throw "Falló la consulta QA en $Base" }
}

if ($Modo -eq 'Rendimiento') {
    Ejecutar-Sql apollo49 @'
SELECT version();
SELECT count(*) AS total, count(*) FILTER (WHERE activo) AS activos,
       count(*) FILTER (WHERE NOT activo) AS inactivos
FROM usuarios WHERE empresa_id = '49000000-0000-4000-8000-000000000001';
ANALYZE usuarios;
'@
    Ejecutar-Sql apollo49 @'
EXPLAIN (ANALYZE, BUFFERS)
SELECT count(*) FROM usuarios
WHERE empresa_id = '49000000-0000-4000-8000-000000000001' AND activo;

EXPLAIN (ANALYZE, BUFFERS)
SELECT id, nombres, apellidos, usuario FROM usuarios
WHERE empresa_id = '49000000-0000-4000-8000-000000000001' AND activo
ORDER BY apellidos, nombres, id OFFSET 0 LIMIT 20;

EXPLAIN (ANALYZE, BUFFERS)
SELECT id FROM usuarios
WHERE empresa_id = '49000000-0000-4000-8000-000000000001' AND activo
ORDER BY apellidos, nombres, id OFFSET 7980 LIMIT 20;

EXPLAIN (ANALYZE, BUFFERS)
SELECT count(*) FROM usuarios
WHERE empresa_id = '49000000-0000-4000-8000-000000000001' AND busqueda LIKE '%nu%';

EXPLAIN (ANALYZE, BUFFERS)
SELECT count(*) FROM usuarios
WHERE empresa_id = '49000000-0000-4000-8000-000000000001' AND numero_documento LIKE '%77004901%';
'@
    return
}

$base = 'apollo49_historica'
docker exec $contenedor createdb -U apollo49 $base
if ($LASTEXITCODE -ne 0) { throw 'La prueba de migración requiere una base histórica nueva' }

$raiz = Join-Path (Resolve-Path -LiteralPath $Worktree).Path 'apps/api/prisma/migrations'
$migraciones = Get-ChildItem -LiteralPath $raiz -Directory | Sort-Object Name
foreach ($migracion in $migraciones) {
    if ($migracion.Name -eq '20261126200000_hu10_busqueda_usuarios') {
        Ejecutar-Sql $base @'
INSERT INTO empresas (id, razon_social, ruc, subdominio, actualizado_en)
VALUES ('49000000-0000-4000-8000-000000000080', 'QA Historica', '20990049008', 'qa-historica', now());
INSERT INTO usuarios (id, empresa_id, nombres, apellidos, usuario, password_hash, rol)
VALUES ('49000000-0000-4000-8000-000000000081', '49000000-0000-4000-8000-000000000080',
        U&'Jos\00E9', U&'\00D1aupari P\00E9rez', 'qa49historico', 'fixture-sin-login', 'TRABAJADOR');
SELECT 'Antes de HU-10' AS etapa, usuario FROM usuarios WHERE usuario = 'qa49historico';
'@
    }
    $archivo = Join-Path $migracion.FullName 'migration.sql'
    $remoto = '/tmp/apo49-migration.sql'
    Write-Output "Aplicando $($migracion.Name)"
    docker cp $archivo "${contenedor}:$remoto"
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo copiar el SQL de migración al contenedor QA' }
    docker exec $contenedor psql -X -U apollo49 -d $base -v ON_ERROR_STOP=1 -f $remoto
    if ($LASTEXITCODE -ne 0) { throw "Falló $($migracion.Name)" }
}

Ejecutar-Sql $base @'
SELECT 'Backfill' AS etapa, busqueda FROM usuarios WHERE usuario = 'qa49historico';
INSERT INTO usuarios (id, empresa_id, nombres, apellidos, usuario, password_hash, rol)
VALUES ('49000000-0000-4000-8000-000000000082', '49000000-0000-4000-8000-000000000080',
        U&'Luc\00EDa', U&'N\00FA\00F1ez', 'qa49nuevo', 'fixture-sin-login', 'TRABAJADOR');
SELECT 'Insercion' AS etapa, busqueda FROM usuarios WHERE usuario = 'qa49nuevo';
DO $$
BEGIN
    IF (SELECT busqueda FROM usuarios WHERE usuario = 'qa49nuevo') IS DISTINCT FROM 'lucia nunez qa49nuevo' THEN
        RAISE EXCEPTION 'El trigger no rellena el texto al insertar';
    END IF;
END
$$;
UPDATE usuarios SET apellidos = U&'Chac\00F3n' WHERE usuario = 'qa49nuevo';
SELECT 'Actualizacion' AS etapa, busqueda FROM usuarios WHERE usuario = 'qa49nuevo';
SELECT extname FROM pg_extension WHERE extname = 'pg_trgm';
SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'usuarios'
  AND indexname IN ('usuarios_busqueda_trgm_idx', 'usuarios_numero_documento_trgm_idx',
                    'usuarios_empresa_sede_idx', 'usuarios_empresa_puesto_idx', 'usuarios_empresa_orden_idx')
ORDER BY indexname;

DO $$
BEGIN
    IF (SELECT busqueda FROM usuarios WHERE usuario = 'qa49historico') IS DISTINCT FROM 'jose naupari perez qa49historico'
       OR (SELECT busqueda FROM usuarios WHERE usuario = 'qa49nuevo') IS DISTINCT FROM 'lucia chacon qa49nuevo'
       OR (SELECT count(*) FROM pg_indexes WHERE tablename = 'usuarios'
           AND indexname IN ('usuarios_busqueda_trgm_idx', 'usuarios_numero_documento_trgm_idx',
                             'usuarios_empresa_sede_idx', 'usuarios_empresa_puesto_idx', 'usuarios_empresa_orden_idx')) <> 5
       OR NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm') THEN
        RAISE EXCEPTION 'Backfill, trigger o índices no coinciden con lo esperado';
    END IF;
END
$$;
'@
