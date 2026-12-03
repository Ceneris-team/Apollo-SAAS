-- HU-10 (APO-51): búsqueda de usuarios por nombre, documento, sede, puesto y estado.

-- Búsqueda por fragmentos ("per" encuentra "Pérez") con índices de trigramas.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Texto de búsqueda: nombres + apellidos + usuario, en minúsculas, sin tildes y
-- solo [a-z0-9 ], igual que normalizar() en nombre-usuario.ts. Lo mantiene un
-- trigger, así ninguna forma de crear o editar usuarios puede olvidarlo.
ALTER TABLE "usuarios" ADD COLUMN "busqueda" VARCHAR(300) NOT NULL DEFAULT '';

CREATE FUNCTION usuarios_texto_busqueda(nombres TEXT, apellidos TEXT, usuario TEXT)
RETURNS TEXT LANGUAGE SQL IMMUTABLE AS $$
  SELECT btrim(regexp_replace(
    lower(translate(
      concat_ws(' ', nombres, apellidos, usuario),
      'ÁÀÄÂÃÉÈËÊÍÌÏÎÓÒÖÔÕÚÙÜÛÑÇáàäâãéèëêíìïîóòöôõúùüûñç',
      'AAAAAEEEEIIIIOOOOOUUUUNCaaaaaeeeeiiiiooooouuuunc'
    )),
    '[^a-z0-9 ]', '', 'g'
  ))
$$;

CREATE FUNCTION usuarios_actualizar_busqueda() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW."busqueda" := usuarios_texto_busqueda(NEW."nombres", NEW."apellidos", NEW."usuario");
  RETURN NEW;
END
$$;

CREATE TRIGGER usuarios_busqueda
  BEFORE INSERT OR UPDATE OF "nombres", "apellidos", "usuario" ON "usuarios"
  FOR EACH ROW EXECUTE FUNCTION usuarios_actualizar_busqueda();

UPDATE "usuarios" SET "busqueda" = usuarios_texto_busqueda("nombres", "apellidos", "usuario");

-- Fragmentos de nombre y de documento.
CREATE INDEX "usuarios_busqueda_trgm_idx" ON "usuarios" USING GIN ("busqueda" gin_trgm_ops);
CREATE INDEX "usuarios_numero_documento_trgm_idx" ON "usuarios" USING GIN ("numero_documento" gin_trgm_ops);

-- Filtros exactos dentro de la empresa y orden del listado (apellidos, nombres).
CREATE INDEX "usuarios_empresa_sede_idx" ON "usuarios" ("empresa_id", "sede_id");
CREATE INDEX "usuarios_empresa_puesto_idx" ON "usuarios" ("empresa_id", "puesto_id");
CREATE INDEX "usuarios_empresa_orden_idx" ON "usuarios" ("empresa_id", "apellidos", "nombres");
