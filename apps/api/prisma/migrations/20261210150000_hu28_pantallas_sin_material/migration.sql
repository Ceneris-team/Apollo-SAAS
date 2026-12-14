ALTER TABLE "capsulas" DROP CONSTRAINT "capsulas_check",
    ADD CONSTRAINT "capsulas_material_por_tipo_check" CHECK (
        ("tipo" = 'JUEGO' AND "material_id" IS NULL)
        OR ("tipo" = 'VIDEO' AND "material_id" IS NOT NULL)
        OR ("tipo" = 'DIAPOSITIVAS' AND (
            "material_id" IS NOT NULL
            OR COALESCE(jsonb_typeof("contenido" -> 'texto') = 'string', false)
        ))
    );
