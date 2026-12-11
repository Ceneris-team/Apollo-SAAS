-- DEF-33 (HU-15): la migración hu15_areas_puestos dejó cada puesto antiguo en el
-- área más frecuente entre sus trabajadores. Los trabajadores de las otras áreas
-- quedaron con un puesto que no pertenece a su área, algo que la API ya no
-- permite crear (MSJ_PUESTO_DE_OTRA_AREA).
--
-- Reparación: el trabajador conserva su área (de ella dependen su supervisor y
-- lo que ve). Para cada combinación puesto + área de trabajador distinta, se crea
-- el puesto «<puesto> (<área>)» dentro de esa área, con el mismo estado y las
-- mismas capacitaciones asignadas que el original, y se mueve ahí a esos
-- trabajadores. Así nadie pierde capacitaciones ni avances (el avance es por
-- trabajador y capacitación). El historial de cambios de puesto no se toca.
DO $$
DECLARE
  r RECORD;
  base TEXT;
  candidato TEXT;
  n INT;
  nuevo UUID;
BEGIN
  FOR r IN
    SELECT DISTINCT p."id" AS puesto_id, p."empresa_id", p."nombre" AS puesto, p."activo",
           u."area_id", a."nombre" AS area
    FROM "usuarios" u
    JOIN "puestos" p ON p."id" = u."puesto_id"
    JOIN "areas" a ON a."id" = u."area_id"
    WHERE p."area_id" IS NOT NULL AND u."area_id" <> p."area_id"
    ORDER BY p."empresa_id", p."nombre", a."nombre"
  LOOP
    base := r.puesto || ' (' || r.area || ')';
    candidato := left(base, 120);
    n := 1;
    -- Nombre único en la empresa (DEF-30): si ya existe, se numera.
    WHILE EXISTS (
      SELECT 1 FROM "puestos"
      WHERE "empresa_id" = r.empresa_id AND clave_catalogo("nombre") = clave_catalogo(candidato)
    ) LOOP
      n := n + 1;
      candidato := left(base, 120 - length(' ' || n)) || ' ' || n;
    END LOOP;

    nuevo := gen_random_uuid();
    INSERT INTO "puestos" ("id", "empresa_id", "area_id", "nombre", "activo")
    VALUES (nuevo, r.empresa_id, r.area_id, candidato, r.activo);

    INSERT INTO "asignaciones_capacitacion"
      ("id", "capacitacion_id", "puesto_id", "fecha_limite", "asignado_por_id", "creado_en")
    SELECT gen_random_uuid(), "capacitacion_id", nuevo, "fecha_limite", "asignado_por_id", "creado_en"
    FROM "asignaciones_capacitacion"
    WHERE "puesto_id" = r.puesto_id;

    UPDATE "usuarios"
    SET "puesto_id" = nuevo
    WHERE "puesto_id" = r.puesto_id AND "area_id" = r.area_id;

    RAISE NOTICE 'DEF-33: puesto "%" dividido; trabajadores del área "%" pasan a "%"',
      r.puesto, r.area, candidato;
  END LOOP;
END
$$;
