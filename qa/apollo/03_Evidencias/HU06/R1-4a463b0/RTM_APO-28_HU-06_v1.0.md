# RTM · APO-28 · HU-06

Ronda 1 · 2026-11-30 · dev · `4a463b09cbbf17170e7f584f4567ba713459d766`

Cobertura diseñada 6/6 (100 %). Cobertura ejecutada y aprobada 5/6 (83.3 %).

| Requisito | Origen | Esperado | Casos | Estado | Evidencias y hallazgo |
|---|---|---|---|---|---|
| RQ-36 | CA 1 de Jira | Credenciales válidas llevan al inicio de su rol y empresa. | CP-089 | Fallido | EV-HU06-R1-WORK-A, EV-HU06-R1-WORK-B, EV-HU06-R1-WB, EV-HU06-R1-HE · DEF-07 |
| RQ-37 | CA 2 de Jira | Credenciales incorrectas reciben el mismo mensaje genérico. | CP-091 | Aprobado | EV-HU06-R1-HB, EV-HU06-R1-BAD-KEY, EV-HU06-R1-BAD-USER |
| RQ-38 | CA 3 de Jira | Cinco fallos consecutivos bloquean la cuenta durante 15 minutos. | CP-092, CP-097 | Aprobado | EV-HU06-R1-HB, EV-HU06-R1-LOCK, EV-HU06-R1-PRISMA, EV-HU06-R1-WB |
| RQ-39 | Detalle 1 de Jira | Las contraseñas se almacenan con Argon2id. | CP-095, CP-096 | Aprobado | EV-HU06-R1-HB, EV-HU06-R1-TEMP, EV-HU06-R1-PSQL |
| RQ-40 | Detalle 2 de Jira | La sesión expira a los 30 minutos de inactividad. | CP-093, CP-094 | Aprobado | EV-HU06-R1-HB, EV-HU06-R1-PRISMA, EV-HU06-R1-IDLE |
| RQ-41 | Detalle 3 de Jira | El login por usuario funciona sin correo electrónico. | CP-090 | Aprobado | EV-HU06-R1-HB, EV-HU06-R1-WB, EV-HU06-R1-PSQL |
