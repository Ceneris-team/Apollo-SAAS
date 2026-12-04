# HT-25 · Observabilidad (logs, métricas, alertas y Sentry)

## Qué quedó configurado

| Pieza | Dónde | Qué hace |
|---|---|---|
| Logs estructurados (APO-433) | `apps/api/src/observabilidad/logger.ts` | API y worker escriben una línea JSON por evento (`nestjs-pino`). Cada petición lleva `req.id` (también en la cabecera `X-Request-Id`), y cuando hay sesión, `empresaId`, `usuarioId` y `rol`. No se guardan cabeceras (cookies) ni la query de la URL. El health check `/api` no se registra. |
| Sentry backend (APO-434) | `apps/api/src/observabilidad/instrument.ts` | Errores no controlados de la API (no los 4xx) y fallos del worker: trabajos SQS en su último intento, y materiales o diapositivas que fallan por algo distinto de una validación. Etiquetas: `request_id`, `empresa_id`, `rol`, `user.id`. |
| Sentry frontend (APO-434) | `apps/client/src/instrument.ts` | Errores de React y JS del navegador. Si una vista no puede dibujarse, se muestra «Algo salió mal» en lugar de una página en blanco. Mismas etiquetas de empresa, rol y usuario. |
| Alertas (APO-435) | `infra/cdk/src/stacks.ts` (`addAlarms`) | `apollo-<stage>-api-errores-5xx`: más del 2 % de respuestas 5xx del balanceador en 5 minutos. `apollo-<stage>-worker-errores`: 5 o más logs `level = "error"` del worker en 5 minutos. Ambas avisan al tema SNS `apollo-<stage>-alertas`, también cuando se recuperan. |

Sentry solo recoge lo necesario: sin cookies, cuerpos de peticiones (contraseñas), query, cabeceras de respuesta ni correos. Sin `SENTRY_DSN` / `VITE_SENTRY_DSN` (desarrollo local) el SDK queda apagado.

## Configuración pendiente en GitHub (environments `qa` y `production`)

| Tipo | Nombre | Para qué | Obligatorio |
|---|---|---|---|
| Variable | `ALERT_EMAILS` | Correos separados por coma que reciben las alertas. Cada persona debe confirmar el correo «AWS Notification - Subscription Confirmation». | Sí, para que la alerta llegue a alguien |
| Secret | `SENTRY_AUTH_TOKEN` | Token de organización de Sentry (Settings → Developer Settings → Organization Tokens) para subir los source maps del frontend. | No (sin él, los errores del frontend se ven con el JS minificado) |
| Variable | `SENTRY_ORG` | Slug de la organización en Sentry (aparece en la URL `https://<slug>.sentry.io`). | Solo con el token |
| Variable | `SENTRY_PROJECT_CLIENT` | Slug del proyecto React en Sentry. | Solo con el token |

Los DSN están en los workflows de despliegue: son públicos y viajan en el JavaScript del navegador.

## Consultas útiles en CloudWatch Logs Insights

Grupo de logs de la API o del worker del stack `Apollo-<stage>-Compute`:

```
fields @timestamp, level, req.method, req.url, res.statusCode, empresaId, msg
| filter level = "error"
| sort @timestamp desc
```

```
# Toda la historia de una petición reportada (id de la cabecera X-Request-Id o de Sentry)
fields @timestamp, level, msg | filter req.id = "<request-id>" | sort @timestamp asc
```

```
# Errores por empresa en el periodo
filter level = "error" | stats count(*) as errores by empresaId | sort errores desc
```

## Cómo verificar los criterios

1. **Alerta del 2 %**: en CloudWatch → Alarms, `apollo-qa-api-errores-5xx` debe estar en `OK`. Para probar el aviso sin provocar errores reales: `aws cloudwatch set-alarm-state --alarm-name apollo-qa-api-errores-5xx --state-value ALARM --state-reason "Prueba HT-25"`. Debe llegar el correo, y otro cuando vuelva a `OK`.
2. **Sentry**: un error no controlado de la API o del frontend aparece en el proyecto correspondiente con `environment = qa`, las etiquetas `empresa_id`, `rol` y `request_id`, y el `user.id`.

## Variables de entorno

- API (`apps/api/.env`): `SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `LOG_LEVEL`, `LOG_PRETTY=true` (logs legibles en local).
- Cliente (`apps/client/.env`): `VITE_SENTRY_DSN`, `VITE_SENTRY_ENVIRONMENT`.
