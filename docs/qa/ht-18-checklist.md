# QA manual de HT-18

Desde la raíz ejecuta `pnpm --filter @apollo/schemas build` y luego `pnpm --filter client dev --host 0.0.0.0`. En el equipo abre `http://localhost:5173/dev/ht-18`. En el teléfono usa la IP local del equipo y el puerto que imprima Vite. La práctica usa los bloques de clasificación, orden y emparejar del examen de prueba.

| Dispositivo | Navegador y lector     | Comprobaciones                                                                                                                                                                                                     |
| ----------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Android     | Chrome, TalkBack       | Tocar pieza y luego destino. Mantener el asa presionada y arrastrar. Desplazar la página desde el texto de la tarjeta y fuera del asa. Verificar los anuncios con TalkBack.                                        |
| iPhone      | Safari, VoiceOver      | Repetir selección, arrastre y desplazamiento. Comprobar que un desplazamiento iniciado fuera del asa no mueve la pieza y que VoiceOver anuncia el cambio.                                                          |
| PC          | Chrome o Firefox, NVDA | Arrastrar con mouse. Con teclado, usar Tab, Espacio para seleccionar e Intro para colocar. En el asa, iniciar con Espacio, elegir con flechas y confirmar con Intro. Comprobar foco visible y anuncios en español. |

- [ ] Clasificación coloca la tarjeta en la columna elegida.
- [ ] Orden muestra el paso en la posición elegida.
- [ ] Emparejar actualiza la pareja y libera cualquier pieza que ya usara ese destino.
- [ ] Soltar fuera de un destino, pulsar Escape durante el arrastre o cancelar una selección conserva el estado.
- [ ] Tocar por segunda vez la misma pieza la deselecciona.
- [ ] Con movimiento reducido y en modo oscuro, el foco y el destino activo siguen siendo visibles.

Registra el dispositivo, la versión del navegador y el resultado para cada fila. Ejecuta las pruebas automáticas con `pnpm --filter client test` después de compilar los esquemas.
