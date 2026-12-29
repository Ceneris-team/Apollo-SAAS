# HT-30 · Envío de correos con Amazon SES

Importa `CorreoModule` en el módulo consumidor e inyecta `CorreoService`. Llama a `enviar({ destinatario, asunto, texto, html })` con una sola dirección y al menos un cuerpo. El consumidor prepara la plantilla y escapa los datos que inserta en HTML. HU-74 puede utilizar este contrato para el resumen semanal.

## Configuración de la API

| Variable         | Valor                                                                                                                                                     |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SES_REGION`     | Región de la identidad verificada en SES. Al quedar vacía, se usa `AWS_REGION`.                                                                           |
| `SES_FROM_EMAIL` | Dirección aprobada de la empresa, verificada en SES o bajo un dominio verificado en esa región.                                                           |
| Credenciales AWS | Cadena estándar del SDK. Usa el rol de ejecución autorizado o un perfil seguro del equipo en pruebas. Concede `ses:SendEmail` para la identidad aprobada. |

El cliente de SES se crea al primer envío válido. Configura los valores para cada entorno antes de reiniciar la API. El estado del sandbox y los límites de envío se verifican en la región correspondiente. En sandbox, usa el simulador de SES o destinatarios verificados y previamente autorizados por el equipo. [Acceso a producción y límites](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html) · [Credenciales en Node.js](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/setting-credentials-node.html)

## Resultado y registro

- `estado: 'aceptado'` confirma que SES aceptó la solicitud. El resultado contiene `intentoId` y, si el proveedor lo devuelve, `mensajeId`. La entrega al buzón se verifica mediante eventos de entrega posteriores. [Referencia de SendEmail](https://docs.aws.amazon.com/ses/latest/APIReference-V2/API_SendEmail.html)
- `ErrorEnvioCorreo` comunica al llamador si hubo un problema de validación, configuración, rechazo explícito de SES o resultado indeterminado. El registro de la API incluye el resultado y el identificador del intento. Omite direcciones, contenido, credenciales y errores crudos del proveedor.
- El SDK está configurado para un intento y la solicitud tiene un plazo de diez segundos. Si el resultado es indeterminado, un nuevo envío podría duplicar un correo que SES ya aceptó. La política de reintentos del proceso consumidor debe considerar ese caso.

## Prueba en el entorno autorizado

1. En la consola de SES de la región elegida, verifica la identidad del remitente, la habilitación de envío y las restricciones del sandbox. Confirma que el rol que ejecutará la prueba tenga permiso de envío.
2. Desde `apps/api`, con la API compilada y las variables configuradas en el entorno autorizado, invoca el servicio contra el simulador de SES. [Prueba de envío con el simulador](https://docs.aws.amazon.com/ses/latest/dg/send-an-email-from-console.html)

   ```bash
   node <<'NODE'
   const { NestFactory } = require('@nestjs/core')
   const { CorreoModule } = require('./dist/correo/correo.module')
   const { CorreoService } = require('./dist/correo/correo.service')

   async function probar() {
     const app = await NestFactory.createApplicationContext(CorreoModule)
     try {
       const resultado = await app.get(CorreoService).enviar({
         destinatario: 'success@simulator.amazonses.com',
         asunto: 'Prueba HT-30',
         texto: 'Mensaje sintético de prueba de Apollo',
       })
       console.log(resultado)
     } finally {
       await app.close()
     }
   }

   probar().catch((error) => {
     console.error({ codigo: error.codigo, intentoId: error.intentoId })
     process.exitCode = 1
   })
   NODE
   ```

3. Comprueba el estado `aceptado`, el ID de SES y el registro con el mismo `intentoId`. Las pruebas automatizadas simulan la aceptación, el rechazo y la indisponibilidad del proveedor. Ejecuta cualquier prueba con un buzón real solo con destinatarios autorizados.
