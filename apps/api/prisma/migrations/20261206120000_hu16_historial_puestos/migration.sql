-- HU-16: historial de cambios de sede, área y puesto, y aviso al trabajador.

-- AlterEnum
ALTER TYPE "TipoNotificacion" ADD VALUE 'CAMBIO_PUESTO';

-- CreateTable
CREATE TABLE "historial_puestos" (
    "id" UUID NOT NULL,
    "empresa_id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "sede_anterior_id" UUID,
    "area_anterior_id" UUID,
    "puesto_anterior_id" UUID,
    "sede_nueva_id" UUID NOT NULL,
    "area_nueva_id" UUID NOT NULL,
    "puesto_nuevo_id" UUID NOT NULL,
    "lote_id" UUID,
    "realizado_por_id" UUID NOT NULL,
    "realizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "historial_puestos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "historial_puestos_usuario_id_realizado_en_idx" ON "historial_puestos"("usuario_id", "realizado_en");

-- CreateIndex
CREATE INDEX "historial_puestos_empresa_id_realizado_en_idx" ON "historial_puestos"("empresa_id", "realizado_en");

-- AddForeignKey
ALTER TABLE "historial_puestos" ADD CONSTRAINT "historial_puestos_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historial_puestos" ADD CONSTRAINT "historial_puestos_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historial_puestos" ADD CONSTRAINT "historial_puestos_realizado_por_id_fkey" FOREIGN KEY ("realizado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historial_puestos" ADD CONSTRAINT "historial_puestos_sede_anterior_id_fkey" FOREIGN KEY ("sede_anterior_id") REFERENCES "sedes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historial_puestos" ADD CONSTRAINT "historial_puestos_area_anterior_id_fkey" FOREIGN KEY ("area_anterior_id") REFERENCES "areas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historial_puestos" ADD CONSTRAINT "historial_puestos_puesto_anterior_id_fkey" FOREIGN KEY ("puesto_anterior_id") REFERENCES "puestos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historial_puestos" ADD CONSTRAINT "historial_puestos_sede_nueva_id_fkey" FOREIGN KEY ("sede_nueva_id") REFERENCES "sedes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historial_puestos" ADD CONSTRAINT "historial_puestos_area_nueva_id_fkey" FOREIGN KEY ("area_nueva_id") REFERENCES "areas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historial_puestos" ADD CONSTRAINT "historial_puestos_puesto_nuevo_id_fkey" FOREIGN KEY ("puesto_nuevo_id") REFERENCES "puestos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- El historial es de solo inserción.
CREATE FUNCTION historial_puestos_inmutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'historial_puestos es de solo inserción';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER historial_puestos_sin_cambios
  BEFORE UPDATE OR DELETE ON "historial_puestos"
  FOR EACH ROW EXECUTE FUNCTION historial_puestos_inmutable();
