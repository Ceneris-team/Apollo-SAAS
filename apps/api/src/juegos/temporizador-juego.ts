import { seleccionPublicaSchema, z, type RespuestaSeleccion } from '@apollo/schemas';

const respuestasSchema = z.array(
  z.object({ itemId: z.string(), opcionId: z.string().nullable() }).strict(),
);
export type RespuestaTemporizada = { itemId: string; opcionId: string | null };

export function avanzarTemporizador(
  payload: unknown,
  guardadas: unknown,
  venceEn: Date | null,
  ahora: Date,
  envio?: RespuestaTemporizada,
) {
  const juego = seleccionPublicaSchema.parse(payload);
  const respuestas: RespuestaSeleccion = respuestasSchema.parse(guardadas) as RespuestaSeleccion;
  const item = juego.data.items[respuestas.length];
  if (!item || !venceEn) return { respuestas, venceEn: null, cambio: false };
  const vencida = ahora.getTime() >= venceEn.getTime();
  if (
    !vencida &&
    (!envio ||
      envio.itemId !== item.id ||
      envio.opcionId === null ||
      !item.opcionesIds.includes(envio.opcionId))
  )
    return { respuestas, venceEn, cambio: false };
  const siguientes = [
    ...respuestas,
    { itemId: item.id, opcionId: vencida ? null : envio!.opcionId },
  ];
  return {
    respuestas: siguientes,
    venceEn:
      siguientes.length === juego.data.items.length
        ? null
        : new Date(ahora.getTime() + (juego.data.segundos ?? 20) * 1000),
    cambio: true,
  };
}
