# APO-365 · HT-11 · Matriz de trazabilidad QA

Ronda 2 · 03/12/2026 · origin/dev · e51b31f6ebd1138ca2fd3d5a7b13c400517d04c1

**❌ En corrección**

| Requisito | Criterio | Caso | Resultado | Evidencia principal |
|---|---|---|---|---|
| RQ-78 | LibreOffice sin interfaz, render activo y bucket configurado | CP-177 | Fallido. Las imágenes runtime y migrate fallaron al generar Prisma. La configuración importa database-url.ts antes de que Docker lo copie. | EV-HT11-R2-01 a 09 |
| RQ-76 | Imágenes y texto de 50 diapositivas en menos de 180 s | CP-178 | Bloqueado en la imagen oficial. El worker de control terminó en 152,895 s, con 150 WebP y 50 textos en orden. Cumplió el límite de 180 s. El build oficial quedó bloqueado. | EV-HT11-R2-12 a 17 |
| RQ-77 | Archivo dañado queda en ERROR con motivo | CP-179, CP-180 | Aprobado en R1. Fuera del alcance de R2. | Informe v1.0 |

El control usó el PPT binario de R1, la imagen auxiliar, PostgreSQL y S3 compatible en Docker. El cronómetro comenzó antes de escribir el PPT al bucket y terminó al observar el render en LISTO.
