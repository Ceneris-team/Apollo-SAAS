# APO-365 · HT-11 · Matriz de trazabilidad QA

Ronda 1 · 01/12/2026 · `origin/dev` · `052a443ccfb7060978d3c7818f7a3318640e7798`

Decisión de cierre **No pasa** · Clasificación **NO APTO**

| Requisito | Criterio | Caso | Resultado | Evidencia principal |
|---|---|---|---|---|
| RQ-76 | CA 1 de Jira · PPT válido de 50 diapositivas con imágenes y texto en menos de 180 s | CP-178 | Bloqueado | EV-HT11-HTTP y EV-HT11-PPT |
| RQ-77 | CA 2 de Jira · Archivo dañado en ERROR con motivo | CP-179, CP-180 | Aprobado en el control local | EV-HT11-HTTP y EV-HT11-POSTGRES |
| RQ-78 | Detalle técnico · LibreOffice sin interfaz y renderizador activo en el contenedor | CP-177 | Fallido · DEF-10 | EV-HT11-CONFIG y EV-HT11-DOCKER |
| RQ-79 | Control complementario · PDF de 50 páginas con imágenes y texto en orden | CP-181 | Aprobado en el control local | EV-HT11-PDF-CTRL, EV-HT11-TEXTO y EV-HT11-WEBP |

Hay casos diseñados para los tres requisitos obligatorios. Uno quedó aprobado en QA local, uno falló por configuración integrada y uno quedó bloqueado. El control complementario del PDF también quedó aprobado. Las evidencias identificadas por EV están dentro del PDF.
