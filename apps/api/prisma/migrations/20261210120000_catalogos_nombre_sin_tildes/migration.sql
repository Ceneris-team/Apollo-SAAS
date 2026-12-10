-- DEF-29 (HU-14) y DEF-30 (HU-15): el nombre de una sede, un área o un puesto es
-- único por empresa sin distinguir mayúsculas, tildes ni espacios de más:
-- «Planta Lurin» choca con «Planta Lurín» y «Produccion» con «Producción».
--
-- clave_catalogo() es la misma regla que claveCatalogo() en
-- src/organizacion/clave-catalogo.ts (lo comprueba clave-catalogo.spec.ts): la
-- usan la API para avisar del duplicado, la carga Excel para encontrar el nombre
-- y estos índices únicos, que tienen la última palabra ante altas simultáneas.
CREATE FUNCTION clave_catalogo(nombre TEXT)
RETURNS TEXT LANGUAGE SQL IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT lower(translate(
    btrim(regexp_replace(normalize(nombre, NFC), '\s+', ' ', 'g')),
    'ÁÀÂÄÃÅĀĂĄÉÈÊËĒĔĖĘĚÍÌÎÏĨĪĬĮÓÒÔÖÕŌŎŐÚÙÛÜŨŪŬŮŰŲÝŸÑŃŅŇÇĆĈĊČŚŜŞŠŹŻŽĜĞĠĢĎĹĻĽŔŖŘŢŤáàâäãåāăąéèêëēĕėęěíìîïĩīĭįóòôöõōŏőúùûüũūŭůűųýÿñńņňçćĉċčśŝşšźżžĝğġģďĺļľŕŗřţť',
    'AAAAAAAAAEEEEEEEEEIIIIIIIIOOOOOOOOUUUUUUUUUUYYNNNNCCCCCSSSSZZZGGGGDLLLRRRTTaaaaaaaaaeeeeeeeeeiiiiiiiioooooooouuuuuuuuuuyynnnncccccsssszzzggggdlllrrrtt'
  ))
$$;

-- Nombres que ya chocan con la regla nueva (creados antes de esta corrección):
-- el más antiguo conserva su nombre y los demás reciben « (duplicado N)» para
-- que el administrador los revise. No se fusiona nada: cada sede, área o puesto
-- conserva sus trabajadores, asignaciones e historial.
WITH repetidos AS (
  SELECT "id", row_number() OVER (
    PARTITION BY "empresa_id", clave_catalogo("nombre") ORDER BY "creado_en", "id"
  ) AS n
  FROM "sedes"
)
UPDATE "sedes" s
SET "nombre" = left(s."nombre", 120 - length(' (duplicado ' || r.n || ')')) || ' (duplicado ' || r.n || ')'
FROM repetidos r
WHERE s."id" = r."id" AND r.n > 1;

WITH repetidos AS (
  SELECT "id", row_number() OVER (
    PARTITION BY "empresa_id", clave_catalogo("nombre") ORDER BY "creado_en", "id"
  ) AS n
  FROM "areas"
)
UPDATE "areas" a
SET "nombre" = left(a."nombre", 120 - length(' (duplicado ' || r.n || ')')) || ' (duplicado ' || r.n || ')'
FROM repetidos r
WHERE a."id" = r."id" AND r.n > 1;

WITH repetidos AS (
  SELECT "id", row_number() OVER (
    PARTITION BY "empresa_id", clave_catalogo("nombre") ORDER BY "creado_en", "id"
  ) AS n
  FROM "puestos"
)
UPDATE "puestos" p
SET "nombre" = left(p."nombre", 120 - length(' (duplicado ' || r.n || ')')) || ' (duplicado ' || r.n || ')'
FROM repetidos r
WHERE p."id" = r."id" AND r.n > 1;

DROP INDEX "sedes_empresa_id_nombre_key";
DROP INDEX "areas_empresa_id_nombre_key";
DROP INDEX "puestos_empresa_id_nombre_key";

CREATE UNIQUE INDEX "sedes_empresa_id_nombre_key" ON "sedes"("empresa_id", clave_catalogo("nombre"));
CREATE UNIQUE INDEX "areas_empresa_id_nombre_key" ON "areas"("empresa_id", clave_catalogo("nombre"));
CREATE UNIQUE INDEX "puestos_empresa_id_nombre_key" ON "puestos"("empresa_id", clave_catalogo("nombre"));
