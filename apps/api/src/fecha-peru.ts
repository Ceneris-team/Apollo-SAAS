/** Fecha de hoy (AAAA-MM-DD) en Perú, para comparar fechas sin hora. */
export function hoyEnPeru(ahora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(ahora);
}
