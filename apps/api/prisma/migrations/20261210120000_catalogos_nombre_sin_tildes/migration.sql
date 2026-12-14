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
--
-- DEF-60 (HU-14) y DEF-61 (HU-15): N es el primer número libre en la empresa.
-- Si ya existe «Planta Lurin (duplicado 2)», el repetido pasa a «(duplicado 3)»
-- en vez de chocar con él y detener el despliegue.
DO $$
DECLARE
  tabla TEXT;
  r RECORD;
  k INT;
  sufijo TEXT;
  candidato TEXT;
  ocupado BOOLEAN;
BEGIN
  FOREACH tabla IN ARRAY ARRAY['sedes', 'areas', 'puestos'] LOOP
    FOR r IN EXECUTE format(
      'SELECT "id", "empresa_id", "nombre" FROM (
         SELECT "id", "empresa_id", "nombre", row_number() OVER (
           PARTITION BY "empresa_id", clave_catalogo("nombre") ORDER BY "creado_en", "id"
         ) AS n
         FROM %I
       ) t WHERE n > 1 ORDER BY "empresa_id", clave_catalogo("nombre"), n',
      tabla
    ) LOOP
      k := 1;
      LOOP
        k := k + 1;
        sufijo := ' (duplicado ' || k || ')';
        candidato := left(r.nombre, 120 - length(sufijo)) || sufijo;
        EXECUTE format(
          'SELECT EXISTS (SELECT 1 FROM %I WHERE "empresa_id" = $1 AND "id" <> $2
             AND clave_catalogo("nombre") = clave_catalogo($3))',
          tabla
        ) INTO ocupado USING r.empresa_id, r.id, candidato;
        EXIT WHEN NOT ocupado;
      END LOOP;
      EXECUTE format('UPDATE %I SET "nombre" = $1 WHERE "id" = $2', tabla)
        USING candidato, r.id;
    END LOOP;
  END LOOP;
END
$$;

DROP INDEX "sedes_empresa_id_nombre_key";
DROP INDEX "areas_empresa_id_nombre_key";
DROP INDEX "puestos_empresa_id_nombre_key";

CREATE UNIQUE INDEX "sedes_empresa_id_nombre_key" ON "sedes"("empresa_id", clave_catalogo("nombre"));
CREATE UNIQUE INDEX "areas_empresa_id_nombre_key" ON "areas"("empresa_id", clave_catalogo("nombre"));
CREATE UNIQUE INDEX "puestos_empresa_id_nombre_key" ON "puestos"("empresa_id", clave_catalogo("nombre"));
