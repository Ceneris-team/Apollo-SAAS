# HT-16: conjunto de evaluación de calidad de IA

El conjunto inicial contiene 10 escenarios ficticios anonimizados y sin datos personales. Cada
archivo usa material ficticio de seguridad laboral y una pregunta esperada con su respuesta
correcta y su fuente.

Para una corrida real se deben reemplazar las 10 referencias por capacitaciones reales
sin datos personales y marcar `"real": true` en cada archivo. El modo `--real` rechaza el
conjunto ficticio actual para que no habilite un despliegue.

## Ejecutar

Modo simulado, sin llamar a Bedrock:

```bash
pnpm --filter api evaluacion:ia -- --block --report ht16-informe.json
```

Modo real, con el modelo configurado en el entorno:

```bash
AWS_REGION=us-east-1 AI_GATEWAY_MODEL_ID=<modelo> \
pnpm --filter api evaluacion:ia -- --real --block --report ht16-informe.json
```

El comando genera `ht16-informe.json` y `ht16-informe.md`.

## Criterio de aceptación

- Una pregunta es aceptada solo si sale del material de referencia, contiene la clave esperada,
  tiene exactamente una opción correcta y esa opción coincide con el resultado esperado.
- Con el 80 % exacto o más permite publicar.
- Un porcentaje menor a 80 %, cero preguntas o cualquier falla impide publicar.
- CI ejecuta una corrida simulada.
- QA y producción ejecutan una corrida real con el modelo configurado antes de desplegar.
