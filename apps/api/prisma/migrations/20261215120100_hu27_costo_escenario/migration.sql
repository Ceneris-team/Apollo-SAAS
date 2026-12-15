-- HU-27: costo provisional de generar un escenario (lo confirma el negocio, como el resto de HU-03).
INSERT INTO "costos_operacion_ia" ("operacion", "creditos", "actualizado_en")
VALUES ('GENERAR_ESCENARIO', 100, CURRENT_TIMESTAMP)
ON CONFLICT ("operacion") DO NOTHING;
