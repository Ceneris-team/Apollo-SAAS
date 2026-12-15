#!/bin/sh
# QA HU-14 (APO-68) R3 · migraciones: CP-405 (DEF-60) y CP-525 a CP-527.
# Uso (raíz del repo, commit 394b328):  sh qa/apollo/scripts/hu14_r3_migraciones.sh <405|413|414|415>
DIR=${DIR:-apps/api/prisma/migrations}   # con DIR se apuntan las migraciones de otro commit (git archive)
P="docker exec -i apollo-qa-db psql -U apollo -v ON_ERROR_STOP=1 -q"
LISTA=$(ls $DIR | grep -v migration_lock)
M=$(echo "$LISTA" | grep -n 20261210120000_catalogos | cut -d: -f1)
L=$(echo "$LISTA" | grep -n 20261214120000_hu14_limite | cut -d: -f1)
T=$(echo "$LISTA" | wc -l)
aplicar() { # base desde hasta (posición 1-based en el orden de carpeta)
  echo "$LISTA" | sed -n "$2,$3p" | while read m; do
    $P -d "$1" < "$DIR/$m/migration.sql" > /dev/null || { echo "FALLÓ $m"; exit 1; }
  done
}
nueva() { $P -d postgres -c "DROP DATABASE IF EXISTS $1 WITH (FORCE)" -c "CREATE DATABASE $1"; }
ver() { $P -d "$1" -At -F ' | ' -c "$2"; }
MIG=$DIR/$(echo "$LISTA" | sed -n "${M}p")/migration.sql
LIM=$DIR/$(echo "$LISTA" | sed -n "${L}p")/migration.sql
E=68680000-0000-4000-8000
SEL="select 'sede', right(id::text,3), left(nombre,26) || case when length(nombre) > 26 then ' … ' || right(nombre,18) else '' end, length(nombre) from sedes order by right(id::text,3); select 'area', right(id::text,3), left(nombre,26) || case when length(nombre) > 26 then ' … ' || right(nombre,18) else '' end, length(nombre) from areas order by right(id::text,3); select 'puesto', right(id::text,3), left(nombre,26) || case when length(nombre) > 26 then ' … ' || right(nombre,18) else '' end, length(nombre) from puestos order by right(id::text,3)"

case "$1" in
404) # CP-404 de la ronda 2 con la migración corregida: los mismos datos, usuarios asignados y otra empresa intacta
  B=apo68_hu14_r3m0; nueva $B; aplicar $B 1 $((M-1))
  $P -d $B < qa/apollo/scripts/hu14_r2_migracion_duplicados.sql
  Q="select a.activo, right(s.id::text,3) as id, e.subdominio, left(s.nombre,26) || case when length(s.nombre) > 26 then ' … ' || right(s.nombre,18) else '' end as nombre, length(s.nombre) as largo, (select count(*) from usuarios u where u.sede_id = s.id) as usuarios from sedes s join empresas e on e.id = s.empresa_id cross join (select true as activo) a where e.subdominio like 'qa-hu14-mig-%' order by right(s.id::text,3)"
  echo "## CP-404 · ANTES de 20261210120000"; ver $B "$Q"
  echo "## Aplicar $(basename $(dirname $MIG))"; $P -d $B < $MIG; echo "exit=$?"
  echo "## DESPUÉS"; ver $B "$Q"
  echo "## Usuarios y áreas conservados"; ver $B "select count(*) as usuarios_con_sede from usuarios where sede_id is not null and empresa_id::text like '68680000-%'; select nombre from areas where empresa_id::text like '68680000-%'"
  echo "## Índices únicos"; ver $B "select indexdef from pg_indexes where indexname in ('sedes_empresa_id_nombre_key','areas_empresa_id_nombre_key','puestos_empresa_id_nombre_key') order by 1"
  ;;
405) # DEF-60: el administrador ya tiene un «(duplicado 2)»
  B=apo68_hu14_r3m1; nueva $B; aplicar $B 1 $((M-1))
  $P -d $B <<SQL
INSERT INTO empresas (id, razon_social, ruc, subdominio, actualizado_en) VALUES
 ('$E-000000000951','QA HU14 R3 Mig A SAC','20686809511','qa-hu14-r3-mig-a', now()),
 ('$E-000000000952','QA HU14 R3 Mig B SAC','20686809521','qa-hu14-r3-mig-b', now());
INSERT INTO sedes (id, empresa_id, nombre, creado_en) VALUES
 ('$E-000000000961','$E-000000000951','Planta Lurín','2026-11-01 10:00'),
 ('$E-000000000962','$E-000000000951','Planta Lurin','2026-11-02 10:00'),
 ('$E-000000000963','$E-000000000951','Planta Lurin (duplicado 2)','2026-11-03 10:00'),
 ('$E-000000000964','$E-000000000952','Planta Lurin','2026-11-04 10:00');
INSERT INTO areas (id, empresa_id, nombre, creado_en) VALUES
 ('$E-000000000971','$E-000000000951','Producción','2026-11-01 10:00'),
 ('$E-000000000972','$E-000000000951','Produccion','2026-11-02 10:00'),
 ('$E-000000000973','$E-000000000951','Produccion (duplicado 2)','2026-11-03 10:00');
INSERT INTO puestos (id, empresa_id, area_id, nombre, creado_en) VALUES
 ('$E-000000000981','$E-000000000951','$E-000000000971','Operario','2026-11-01 10:00'),
 ('$E-000000000982','$E-000000000951','$E-000000000971','Operarío','2026-11-02 10:00'),
 ('$E-000000000983','$E-000000000951','$E-000000000971','Operario (duplicado 2)','2026-11-03 10:00');
SQL
  echo "## CP-405 · ANTES: el administrador ya tiene «(duplicado 2)» en sedes, áreas y puestos"; ver $B "$SEL"
  echo "## Aplicar $(basename $(dirname $MIG))"; $P -d $B < $MIG; echo "exit=$?"
  echo "## DESPUÉS"; ver $B "$SEL"
  echo "## Índice único: «Planta Lurin» otra vez debe fallar"
  $P -d $B -c "INSERT INTO sedes (id, empresa_id, nombre) VALUES (gen_random_uuid(), '$E-000000000951', 'PLANTA LURÍN')" 2>&1 | grep -E "ERROR|duplicate" | head -2
  echo "## Resto de migraciones"; aplicar $B $((M+1)) $T; echo "exit=$?"
  ;;
413) # varios repetidos, huecos y nombres de 120 caracteres
  B=apo68_hu14_r3m2; nueva $B; aplicar $B 1 $((M-1))
  $P -d $B <<SQL
INSERT INTO empresas (id, razon_social, ruc, subdominio, actualizado_en) VALUES
 ('$E-000000000951','QA HU14 R3 Mig A SAC','20686809511','qa-hu14-r3-mig-a', now());
INSERT INTO sedes (id, empresa_id, nombre, creado_en) VALUES
 ('$E-000000000961','$E-000000000951','Planta Lurín','2026-11-01 10:00'),
 ('$E-000000000962','$E-000000000951','Planta Lurin','2026-11-02 10:00'),
 ('$E-000000000963','$E-000000000951','PLANTA  LURIN','2026-11-03 10:00'),
 ('$E-000000000964','$E-000000000951','Planta  Lurín','2026-11-04 10:00'),
 ('$E-000000000965','$E-000000000951','Planta Lurin (duplicado 2)','2026-11-05 10:00'),
 ('$E-000000000970','$E-000000000951','Plánta Lurin','2026-11-04 12:00'),
 ('$E-000000000966','$E-000000000951','Planta Lurin (duplicado 4)','2026-11-06 10:00'),
 ('$E-000000000967','$E-000000000951','Sede ' || repeat('á',115),'2026-11-07 10:00'),
 ('$E-000000000968','$E-000000000951','Sede ' || repeat('a',115),'2026-11-08 10:00'),
 ('$E-000000000969','$E-000000000951', left('Sede ' || repeat('a',115), 106) || ' (duplicado 2)','2026-11-09 10:00');
SQL
  echo "## CP-525 · ANTES: 5 variantes, «(duplicado 2)» y «(duplicado 4)» ya usados, y nombres de 120 caracteres"; ver $B "$SEL"
  echo "## Aplicar $(basename $(dirname $MIG))"; $P -d $B < $MIG; echo "exit=$?"
  echo "## DESPUÉS"; ver $B "$SEL"
  echo "## Nombres únicos por clave y largo máximo"
  ver $B "select count(*) as sedes, count(distinct clave_catalogo(nombre)) as claves_distintas, max(length(nombre)) as largo_max from sedes"
  ;;
414) # tope de plan en la migración de límites: empresas que ya superan su plan
  B=apo68_hu14_r3m3; nueva $B; aplicar $B 1 $((L-1))
  $P -d $B <<SQL
INSERT INTO empresas (id, razon_social, ruc, subdominio, plan_id, actualizado_en) VALUES
 ('$E-000000000991','Mig Estándar con 12','20686809911','mig-std-12','ESTANDAR', now()),
 ('$E-000000000992','Mig Básico con 5','20686809921','mig-bas-5','BASICO', now()),
 ('$E-000000000993','Mig Básico con 3','20686809931','mig-bas-3','BASICO', now()),
 ('$E-000000000994','Mig Básico 2 activas 4 inactivas','20686809941','mig-bas-2i','BASICO', now()),
 ('$E-000000000995','Mig Premium con 2','20686809951','mig-pre-2','PREMIUM', now());
INSERT INTO sedes (id, empresa_id, nombre, activa)
SELECT gen_random_uuid(), ('$E-0000000009' || e || '')::uuid, 'S' || n, true
FROM (VALUES ('91',12),('92',5),('93',3),('94',2),('95',2)) v(e,c), generate_series(1,12) n WHERE n <= v.c;
INSERT INTO sedes (id, empresa_id, nombre, activa)
SELECT gen_random_uuid(), '$E-000000000994', 'I' || n, false FROM generate_series(1,4) n;
SQL
  echo "## CP-526 · ANTES (sedes activas por empresa)"; ver $B "select subdominio, plan_id, (select count(*) from sedes s where s.empresa_id=e.id and activa) as activas, (select count(*) from sedes s where s.empresa_id=e.id and not activa) as inactivas from empresas e where subdominio like 'mig-%' order by 1"
  echo "## Aplicar $(basename $(dirname $LIM))"; $P -d $B < $LIM; echo "exit=$?"
  echo "## DESPUÉS: tope del plan y excepción por empresa"
  ver $B "select e.subdominio, e.plan_id, p.max_sedes as tope_plan, e.limite_sedes as excepcion from empresas e join planes p on p.id=e.plan_id where e.subdominio like 'mig-%' order by 1"
  echo "## Ninguna sede se desactivó"; ver $B "select count(*) filter (where activa) as activas, count(*) filter (where not activa) as inactivas from sedes"
  ;;
415) # base que ya tenía la versión anterior de la migración (adbada1) → prisma migrate deploy
  PW=$(grep ^DATABASE_URL apps/api/.env | sed -E 's#.*://apollo:([^@]+)@.*#\1#')
  B=apo68_hu14_r3m4
  $P -d postgres -c "DROP DATABASE IF EXISTS $B WITH (FORCE)" -c "CREATE DATABASE $B TEMPLATE apo68_hu14_r2"
  echo "## CP-527 · base de la ronda 2 (migración anterior ya aplicada, checksum distinto)"
  ver $B "select count(*) as migraciones from _prisma_migrations; select left(checksum,12) as checksum_aplicado from _prisma_migrations where migration_name like '20261210120000_catalogos%'"
  echo "## prisma migrate deploy"
  (cd apps/api && DATABASE_URL="postgresql://apollo:$PW@127.0.0.1:5434/$B?schema=public" node_modules/.bin/prisma migrate deploy 2>&1 | tail -6; echo "exit=$?")
  echo "## prisma migrate status"
  (cd apps/api && DATABASE_URL="postgresql://apollo:$PW@127.0.0.1:5434/$B?schema=public" node_modules/.bin/prisma migrate status 2>&1 | tail -4)
  ver $B "select count(*) as migraciones from _prisma_migrations; select id, max_sedes from planes order by id"
  ;;
esac
