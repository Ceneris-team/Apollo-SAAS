-- HU-27: generar escenarios de decisión consume créditos de IA.
-- El valor nuevo se usa en la migración siguiente: PostgreSQL no permite usarlo en la misma transacción.
ALTER TYPE "OperacionIa" ADD VALUE IF NOT EXISTS 'GENERAR_ESCENARIO';
