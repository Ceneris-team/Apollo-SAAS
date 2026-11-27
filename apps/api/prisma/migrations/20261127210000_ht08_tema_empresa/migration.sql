-- HT-08 (APO-353): colores de marca por empresa. Nulos = tema Apollo por defecto.
-- El formato (#rrggbb) se garantiza también en la BD; el contraste lo valida la API.
ALTER TABLE "empresas"
  ADD COLUMN "color_primario" CHAR(7),
  ADD COLUMN "color_acento" CHAR(7);

ALTER TABLE "empresas"
  ADD CONSTRAINT "empresas_color_primario_hex" CHECK ("color_primario" ~ '^#[0-9a-f]{6}$'),
  ADD CONSTRAINT "empresas_color_acento_hex" CHECK ("color_acento" ~ '^#[0-9a-f]{6}$');
