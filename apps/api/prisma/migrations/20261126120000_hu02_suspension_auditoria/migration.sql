-- HU-02: "INACTIVA" pasa a llamarse "SUSPENDIDA" (renombrar conserva las filas existentes)
ALTER TYPE "EstadoEmpresa" RENAME VALUE 'INACTIVA' TO 'SUSPENDIDA';

-- CreateEnum
CREATE TYPE "AccionEmpresa" AS ENUM ('SUSPENDER', 'REACTIVAR');

-- CreateTable
CREATE TABLE "auditoria_empresas" (
    "id" UUID NOT NULL,
    "empresa_id" UUID NOT NULL,
    "accion" "AccionEmpresa" NOT NULL,
    "estado_anterior" "EstadoEmpresa" NOT NULL,
    "estado_nuevo" "EstadoEmpresa" NOT NULL,
    "motivo" VARCHAR(500),
    "realizado_por_id" UUID NOT NULL,
    "realizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auditoria_empresas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "auditoria_empresas_empresa_id_realizado_en_idx" ON "auditoria_empresas"("empresa_id", "realizado_en");

-- AddForeignKey
ALTER TABLE "auditoria_empresas" ADD CONSTRAINT "auditoria_empresas_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria_empresas" ADD CONSTRAINT "auditoria_empresas_realizado_por_id_fkey" FOREIGN KEY ("realizado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- La bitácora es append-only: se prohíbe modificar o borrar registros.
CREATE FUNCTION auditoria_empresas_inmutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'auditoria_empresas es de solo inserción';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER auditoria_empresas_sin_cambios
  BEFORE UPDATE OR DELETE ON "auditoria_empresas"
  FOR EACH ROW EXECUTE FUNCTION auditoria_empresas_inmutable();
