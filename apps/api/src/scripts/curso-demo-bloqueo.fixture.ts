export const cursoDemoBloqueo = {
  curso: {
    titulo: '[Demo] Bloqueo y aislamiento de equipos',
    descripcion:
      'Curso de prueba con una pantalla inicial, una guía PDF, nueve minijuegos y cuatro preguntas.',
    categoria: 'Seguridad',
    duracionMinutos: 8,
    notaMinima: 11,
    intentos: 3,
    preguntasEvaluacion: 1,
    permitirRetroceder: true,
    permitirRepetirJuegos: false,
  },
  capsulas: [
    {
      titulo: 'Antes de iniciar',
      tipo: 'DIAPOSITIVAS',
      contenido: {
        texto:
          'Lee el procedimiento y responde la pregunta inicial. Después usa Anterior y Siguiente para probar los minijuegos, consultar la guía PDF y practicar con las preguntas del curso.',
      },
      descripcion: null,
    },
    {
      titulo: 'Ordenar los pasos del bloqueo',
      tipo: 'JUEGO',
      contenido: {},
      descripcion: null,
      juego: {
        data: {
          steps: [
            {
              id: '57d52880-537f-4fb2-8e59-0fa58b9f5085',
              texto: 'Apagar el equipo',
              explanation: 'Primero detén el equipo para evitar que siga operando.',
            },
            {
              id: '3ad18f19-d0e8-4201-9d5b-feba9c30bdf9',
              texto: 'Bloquear la fuente de energía',
              explanation: 'El bloqueo impide que otra persona reactive la energía.',
            },
            {
              id: 'b026065f-2816-4b52-982e-c457719b5924',
              texto: 'Verificar que el equipo esté desenergizado',
              explanation: 'Al final, verifica que el equipo quedó desenergizado.',
            },
          ],
        },
        config: {
          passingScore: 4,
          pointsPerHit: 2,
          requireCompletion: true,
        },
        version: '1.0',
        templateId: 'drag_drop_blocks',
      },
    },
    {
      titulo: 'Guía de bloqueo de equipos',
      tipo: 'JUEGO',
      contenido: {},
      descripcion: null,
      juego: {
        data: {
          pages: 2,
          title: 'Guía de bloqueo de equipos',
          documentAsset: 'guia',
        },
        assets: {
          guia: '/guia-bloqueo.pdf',
        },
        config: {
          passingScore: 5,
          pointsPerHit: 5,
          requireCompletion: true,
        },
        version: '1.0',
        templateId: 'document_viewer',
      },
    },
    {
      titulo: 'Clasificar condiciones de seguridad',
      tipo: 'JUEGO',
      contenido: {},
      descripcion: null,
      juego: {
        data: {
          items: [
            {
              id: '22b24a8e-8ca8-458e-b696-b2d59847a2b8',
              texto: 'Pasillo libre de obstáculos',
              correctaId: '05c1c424-a95f-44b4-b8ab-4af845c69029',
              explanation: 'La condición reduce la exposición al riesgo.',
              opcionesIds: [
                '05c1c424-a95f-44b4-b8ab-4af845c69029',
                '25472187-bb9c-476d-bb35-29ea192d2ba8',
              ],
            },
            {
              id: 'defb5f41-d2d3-466d-804b-dfe2b6a16f42',
              texto: 'Salida de emergencia bloqueada',
              correctaId: '25472187-bb9c-476d-bb35-29ea192d2ba8',
              explanation: 'La condición puede provocar un incidente o dificultar la evacuación.',
              opcionesIds: [
                '05c1c424-a95f-44b4-b8ab-4af845c69029',
                '25472187-bb9c-476d-bb35-29ea192d2ba8',
              ],
            },
            {
              id: 'c515f3c8-6878-4adb-a440-302ab28da427',
              texto: 'Zona de trabajo señalizada',
              correctaId: '05c1c424-a95f-44b4-b8ab-4af845c69029',
              explanation: 'La condición reduce la exposición al riesgo.',
              opcionesIds: [
                '05c1c424-a95f-44b4-b8ab-4af845c69029',
                '25472187-bb9c-476d-bb35-29ea192d2ba8',
              ],
            },
            {
              id: 'abfb5647-54a8-4db1-8bc6-af5dd7d27d54',
              texto: 'Piso mojado sin aviso',
              correctaId: '25472187-bb9c-476d-bb35-29ea192d2ba8',
              explanation: 'La condición puede provocar un incidente o dificultar la evacuación.',
              opcionesIds: [
                '05c1c424-a95f-44b4-b8ab-4af845c69029',
                '25472187-bb9c-476d-bb35-29ea192d2ba8',
              ],
            },
          ],
          opciones: [
            {
              id: '05c1c424-a95f-44b4-b8ab-4af845c69029',
              texto: 'Condición segura',
            },
            {
              id: '25472187-bb9c-476d-bb35-29ea192d2ba8',
              texto: 'Condición de riesgo',
            },
          ],
        },
        config: {
          passingScore: 3,
          pointsPerHit: 1,
          requireCompletion: true,
        },
        version: '1.0',
        templateId: 'classify_blocks',
      },
    },
    {
      titulo: 'Emparejar equipos de protección',
      tipo: 'JUEGO',
      contenido: {},
      descripcion: null,
      juego: {
        data: {
          items: [
            {
              id: 'cc9a232c-017c-4874-bad3-f3603addeff5',
              texto: 'Protección de la cabeza',
              correctaId: '90207810-040a-4ad9-b101-17e68c5a58a6',
              explanation: 'Casco de seguridad corresponde a esta parte del cuerpo.',
              opcionesIds: [
                '90207810-040a-4ad9-b101-17e68c5a58a6',
                'f66457ce-4905-47b8-97ed-fdfbc1361538',
                '731908dd-0806-43da-9aa1-d3852c6ff3d4',
              ],
            },
            {
              id: 'b9e94e86-9ad0-4664-afba-5999096b5c32',
              texto: 'Protección ocular',
              correctaId: 'f66457ce-4905-47b8-97ed-fdfbc1361538',
              explanation: 'Gafas de seguridad corresponde a esta parte del cuerpo.',
              opcionesIds: [
                '90207810-040a-4ad9-b101-17e68c5a58a6',
                'f66457ce-4905-47b8-97ed-fdfbc1361538',
                '731908dd-0806-43da-9aa1-d3852c6ff3d4',
              ],
            },
            {
              id: 'c6ac4234-7dbb-4e2a-8fab-912a645866c8',
              texto: 'Protección auditiva',
              correctaId: '731908dd-0806-43da-9aa1-d3852c6ff3d4',
              explanation: 'Protectores auditivos corresponde a esta parte del cuerpo.',
              opcionesIds: [
                '90207810-040a-4ad9-b101-17e68c5a58a6',
                'f66457ce-4905-47b8-97ed-fdfbc1361538',
                '731908dd-0806-43da-9aa1-d3852c6ff3d4',
              ],
            },
          ],
          opciones: [
            {
              id: '90207810-040a-4ad9-b101-17e68c5a58a6',
              texto: 'Casco de seguridad',
            },
            {
              id: 'f66457ce-4905-47b8-97ed-fdfbc1361538',
              texto: 'Gafas de seguridad',
            },
            {
              id: '731908dd-0806-43da-9aa1-d3852c6ff3d4',
              texto: 'Protectores auditivos',
            },
          ],
        },
        config: {
          passingScore: 2,
          pointsPerHit: 1,
          requireCompletion: true,
        },
        version: '1.0',
        templateId: 'match_pairs',
      },
    },
    {
      titulo: 'Verdadero o falso de seguridad',
      tipo: 'JUEGO',
      contenido: {},
      descripcion: null,
      juego: {
        data: {
          items: [
            {
              id: '98781536-addd-4dd7-8871-02fdff4495f4',
              texto: 'Las salidas de emergencia deben estar libres.',
              correctaId: '5bc79ad2-47e5-4523-afed-ff6523a8afb8',
              explanation: 'Una salida libre permite evacuar sin obstáculos.',
              opcionesIds: [
                '5bc79ad2-47e5-4523-afed-ff6523a8afb8',
                '47769486-1c69-4372-afa4-3200206d67e0',
              ],
            },
            {
              id: 'd0e2d0b0-cf25-4090-8698-edac0c8f6255',
              texto: 'Solo se reporta un riesgo si ya causó un accidente.',
              correctaId: '47769486-1c69-4372-afa4-3200206d67e0',
              explanation: 'Se reportan los riesgos antes de que se conviertan en accidentes.',
              opcionesIds: [
                '5bc79ad2-47e5-4523-afed-ff6523a8afb8',
                '47769486-1c69-4372-afa4-3200206d67e0',
              ],
            },
            {
              id: '247b2677-2e2c-4c8c-8c11-46046dd8a031',
              texto: 'Hay que revisar el estado del equipo de protección antes de usarlo.',
              correctaId: '5bc79ad2-47e5-4523-afed-ff6523a8afb8',
              explanation: 'Revisar el equipo permite detectar daños antes de usarlo.',
              opcionesIds: [
                '5bc79ad2-47e5-4523-afed-ff6523a8afb8',
                '47769486-1c69-4372-afa4-3200206d67e0',
              ],
            },
            {
              id: 'cc0caf95-6086-4d1e-ba69-927c64a57cb4',
              texto: 'Una señal de advertencia permite ignorar el peligro.',
              correctaId: '47769486-1c69-4372-afa4-3200206d67e0',
              explanation: 'Una señal advierte del peligro y no elimina el riesgo.',
              opcionesIds: [
                '5bc79ad2-47e5-4523-afed-ff6523a8afb8',
                '47769486-1c69-4372-afa4-3200206d67e0',
              ],
            },
            {
              id: '9e5f9e24-02aa-4016-87d0-63380111da15',
              texto: 'Conviene conocer la ruta de evacuación antes de iniciar la jornada.',
              correctaId: '5bc79ad2-47e5-4523-afed-ff6523a8afb8',
              explanation: 'Conocer la ruta de antemano facilita una evacuación segura.',
              opcionesIds: [
                '5bc79ad2-47e5-4523-afed-ff6523a8afb8',
                '47769486-1c69-4372-afa4-3200206d67e0',
              ],
            },
          ],
          opciones: [
            {
              id: '5bc79ad2-47e5-4523-afed-ff6523a8afb8',
              texto: 'Verdadero',
            },
            {
              id: '47769486-1c69-4372-afa4-3200206d67e0',
              texto: 'Falso',
            },
          ],
          segundos: 20,
        },
        config: {
          passingScore: 3,
          pointsPerHit: 1,
          requireCompletion: true,
        },
        version: '1.0',
        templateId: 'true_false',
      },
    },
    {
      titulo: 'Decidir ante un riesgo',
      tipo: 'JUEGO',
      contenido: {},
      descripcion: null,
      juego: {
        data: {
          items: [
            {
              id: '7e56935a-3ca9-4554-a9fe-75f1df521c4a',
              texto: 'Encuentras una salida de emergencia bloqueada por cajas.',
              correctaId: 'd5f51bf2-b0c1-4f53-a180-404a16a6bcfc',
              explanation: 'El equipo recibe el aviso y puede restablecer el acceso.',
              opcionesIds: [
                'd5f51bf2-b0c1-4f53-a180-404a16a6bcfc',
                'a2c540b8-74a5-4c0c-979b-381f1d7eaad7',
              ],
            },
          ],
          opciones: [
            {
              id: 'd5f51bf2-b0c1-4f53-a180-404a16a6bcfc',
              texto: 'Informar desde una zona segura',
              consecuencia: 'El equipo recibe el aviso y restablece el acceso sin exponerte.',
            },
            {
              id: 'a2c540b8-74a5-4c0c-979b-381f1d7eaad7',
              texto: 'Continuar sin informar',
              consecuencia: 'La salida sigue bloqueada y aumenta el riesgo ante una emergencia.',
            },
          ],
        },
        config: {
          passingScore: 1,
          pointsPerHit: 1,
          requireCompletion: true,
        },
        version: '1.1',
        templateId: 'decision_scenario',
      },
    },
    {
      titulo: 'Emparejar señales de seguridad',
      tipo: 'JUEGO',
      contenido: {},
      descripcion: null,
      juego: {
        data: {
          items: [
            {
              id: '13ae5883-dbfc-4cee-b873-d333aa9ac8f1',
              texto: 'Usar protección ocular',
              correctaId: '9558833b-62c7-4f0a-b91c-202bfec46d14',
              explanation: 'La señal indica una acción obligatoria.',
              opcionesIds: [
                '9558833b-62c7-4f0a-b91c-202bfec46d14',
                'f08cf979-2b12-4ea2-967f-b1f7ab4b94d3',
                '18df067b-9b95-4226-b6b7-bf3ffc37a79f',
                '24f24fbb-5048-4c7c-8faf-422c720979a4',
              ],
            },
            {
              id: 'e93fe776-8497-444a-aec6-2e12383ba9c9',
              texto: 'Piso resbaladizo',
              correctaId: 'f08cf979-2b12-4ea2-967f-b1f7ab4b94d3',
              explanation: 'La señal avisa de un peligro.',
              opcionesIds: [
                '9558833b-62c7-4f0a-b91c-202bfec46d14',
                'f08cf979-2b12-4ea2-967f-b1f7ab4b94d3',
                '18df067b-9b95-4226-b6b7-bf3ffc37a79f',
                '24f24fbb-5048-4c7c-8faf-422c720979a4',
              ],
            },
            {
              id: '966b10c1-6ce2-4118-a84c-0009be64d353',
              texto: 'Prohibido el ingreso',
              correctaId: '18df067b-9b95-4226-b6b7-bf3ffc37a79f',
              explanation: 'La señal indica una acción restringida.',
              opcionesIds: [
                '9558833b-62c7-4f0a-b91c-202bfec46d14',
                'f08cf979-2b12-4ea2-967f-b1f7ab4b94d3',
                '18df067b-9b95-4226-b6b7-bf3ffc37a79f',
                '24f24fbb-5048-4c7c-8faf-422c720979a4',
              ],
            },
            {
              id: 'c7442ce6-8ca3-431c-ac09-caa411b87321',
              texto: 'Salida de emergencia',
              correctaId: '24f24fbb-5048-4c7c-8faf-422c720979a4',
              explanation: 'La señal identifica una ruta de evacuación.',
              opcionesIds: [
                '9558833b-62c7-4f0a-b91c-202bfec46d14',
                'f08cf979-2b12-4ea2-967f-b1f7ab4b94d3',
                '18df067b-9b95-4226-b6b7-bf3ffc37a79f',
                '24f24fbb-5048-4c7c-8faf-422c720979a4',
              ],
            },
          ],
          opciones: [
            {
              id: '9558833b-62c7-4f0a-b91c-202bfec46d14',
              texto: 'Obligación',
            },
            {
              id: 'f08cf979-2b12-4ea2-967f-b1f7ab4b94d3',
              texto: 'Advertencia',
            },
            {
              id: '18df067b-9b95-4226-b6b7-bf3ffc37a79f',
              texto: 'Prohibición',
            },
            {
              id: '24f24fbb-5048-4c7c-8faf-422c720979a4',
              texto: 'Emergencia',
            },
          ],
        },
        config: {
          passingScore: 3,
          pointsPerHit: 1,
          requireCompletion: true,
        },
        version: '1.0',
        templateId: 'match_pairs',
      },
    },
    {
      titulo: 'Clasificar hallazgos antes de comenzar',
      tipo: 'JUEGO',
      contenido: {},
      descripcion: null,
      juego: {
        data: {
          items: [
            {
              id: 'edf0bdf8-dac8-4680-ab8d-9364c2a47bbb',
              texto: 'Hay objetos en el pasillo',
              correctaId: '865bde12-3e88-4670-8aee-35fcffeb2c35',
              explanation: 'El hallazgo afecta el área de trabajo.',
              opcionesIds: [
                '865bde12-3e88-4670-8aee-35fcffeb2c35',
                'ebcb07aa-fb85-4987-af6e-faf695cb7011',
                'ba21e0fb-e214-4dba-81a1-13fff442d860',
              ],
            },
            {
              id: '78f66929-84ec-43ad-9780-1e812c3d224c',
              texto: 'Las gafas están rajadas',
              correctaId: 'ebcb07aa-fb85-4987-af6e-faf695cb7011',
              explanation: 'El hallazgo corresponde a protección personal.',
              opcionesIds: [
                '865bde12-3e88-4670-8aee-35fcffeb2c35',
                'ebcb07aa-fb85-4987-af6e-faf695cb7011',
                'ba21e0fb-e214-4dba-81a1-13fff442d860',
              ],
            },
            {
              id: 'c4ed65ac-4eaa-4b9c-aa82-78a0da6e579f',
              texto: 'Falta el permiso de trabajo',
              correctaId: 'ba21e0fb-e214-4dba-81a1-13fff442d860',
              explanation: 'El permiso es parte de la documentación.',
              opcionesIds: [
                '865bde12-3e88-4670-8aee-35fcffeb2c35',
                'ebcb07aa-fb85-4987-af6e-faf695cb7011',
                'ba21e0fb-e214-4dba-81a1-13fff442d860',
              ],
            },
            {
              id: 'ec28c3d1-0931-49aa-bc91-e316d6459c99',
              texto: 'El acceso está obstruido',
              correctaId: '865bde12-3e88-4670-8aee-35fcffeb2c35',
              explanation: 'Hay que mantener despejados los accesos.',
              opcionesIds: [
                '865bde12-3e88-4670-8aee-35fcffeb2c35',
                'ebcb07aa-fb85-4987-af6e-faf695cb7011',
                'ba21e0fb-e214-4dba-81a1-13fff442d860',
              ],
            },
          ],
          opciones: [
            {
              id: '865bde12-3e88-4670-8aee-35fcffeb2c35',
              texto: 'Área de trabajo',
            },
            {
              id: 'ebcb07aa-fb85-4987-af6e-faf695cb7011',
              texto: 'Equipo de protección',
            },
            {
              id: 'ba21e0fb-e214-4dba-81a1-13fff442d860',
              texto: 'Documentación',
            },
          ],
        },
        config: {
          passingScore: 3,
          pointsPerHit: 1,
          requireCompletion: true,
        },
        version: '1.0',
        templateId: 'classify_blocks',
      },
    },
    {
      titulo: 'Verdadero o falso de inspección previa',
      tipo: 'JUEGO',
      contenido: {},
      descripcion: null,
      juego: {
        data: {
          items: [
            {
              id: '026d23b0-172f-4f2d-8dd1-e32b21400981',
              texto: 'Los accesos de emergencia deben mantenerse despejados.',
              correctaId: '687f8bad-47f7-4a3c-8235-30db3022a401',
              explanation: 'La evacuación depende de que las rutas estén libres.',
              opcionesIds: [
                '687f8bad-47f7-4a3c-8235-30db3022a401',
                '00076099-72ea-4aa5-b5d1-3b4ef06aacbf',
              ],
            },
            {
              id: 'db87a3ba-ad1e-4a72-ba27-45c5d7d92264',
              texto: 'Un aviso verbal reemplaza el permiso que exige el procedimiento.',
              correctaId: '00076099-72ea-4aa5-b5d1-3b4ef06aacbf',
              explanation: 'El permiso es el registro formal de autorización.',
              opcionesIds: [
                '687f8bad-47f7-4a3c-8235-30db3022a401',
                '00076099-72ea-4aa5-b5d1-3b4ef06aacbf',
              ],
            },
            {
              id: 'c85f69b5-1901-4425-aa13-0777f0d3a596',
              texto: 'Se debe informar cuando una señal de advertencia no se puede leer.',
              correctaId: '687f8bad-47f7-4a3c-8235-30db3022a401',
              explanation: 'Una señal ilegible no comunica el riesgo.',
              opcionesIds: [
                '687f8bad-47f7-4a3c-8235-30db3022a401',
                '00076099-72ea-4aa5-b5d1-3b4ef06aacbf',
              ],
            },
            {
              id: 'inspeccion-previa-4',
              texto: 'Un equipo dañado puede utilizarse si la tarea es corta.',
              correctaId: '00076099-72ea-4aa5-b5d1-3b4ef06aacbf',
              explanation: 'El daño debe reportarse antes de usar el equipo.',
              opcionesIds: [
                '687f8bad-47f7-4a3c-8235-30db3022a401',
                '00076099-72ea-4aa5-b5d1-3b4ef06aacbf',
              ],
            },
            {
              id: 'inspeccion-previa-5',
              texto: 'Se deben revisar los controles antes de iniciar la tarea.',
              correctaId: '687f8bad-47f7-4a3c-8235-30db3022a401',
              explanation: 'La revisión ayuda a identificar y controlar riesgos antes de comenzar.',
              opcionesIds: [
                '687f8bad-47f7-4a3c-8235-30db3022a401',
                '00076099-72ea-4aa5-b5d1-3b4ef06aacbf',
              ],
            },
          ],
          opciones: [
            {
              id: '687f8bad-47f7-4a3c-8235-30db3022a401',
              texto: 'Verdadero',
            },
            {
              id: '00076099-72ea-4aa5-b5d1-3b4ef06aacbf',
              texto: 'Falso',
            },
          ],
          segundos: 20,
        },
        config: {
          passingScore: 2,
          pointsPerHit: 1,
          requireCompletion: true,
        },
        version: '1.0',
        templateId: 'true_false',
      },
    },
    {
      titulo: 'Decidir ante un hallazgo en la zona',
      tipo: 'JUEGO',
      contenido: {},
      descripcion: null,
      juego: {
        data: {
          items: [
            {
              id: 'c00b11b5-4da3-4fcf-a5e8-c6d6e277d153',
              texto: 'Notas un daño visible en el equipo antes de usarlo.',
              correctaId: '94ca420c-fe0a-465c-83f6-d9eb3ef09391',
              explanation: 'Detenerse permite comunicar el hallazgo antes de empezar.',
              opcionesIds: [
                '94ca420c-fe0a-465c-83f6-d9eb3ef09391',
                'e142bb31-244a-432d-a536-a36d9e2d1196',
                'f88013c0-2634-426a-8967-a0fa92835eaf',
              ],
            },
            {
              id: 'e96f2b40-bf5d-472f-8788-15cf858b040c',
              texto: 'El alcance de la tarea programada cambió.',
              correctaId: 'e142bb31-244a-432d-a536-a36d9e2d1196',
              explanation: 'La revisión permite confirmar los controles para el nuevo alcance.',
              opcionesIds: [
                '94ca420c-fe0a-465c-83f6-d9eb3ef09391',
                'e142bb31-244a-432d-a536-a36d9e2d1196',
                'f88013c0-2634-426a-8967-a0fa92835eaf',
              ],
            },
            {
              id: 'd3814013-7bdc-4ab7-828e-e4ded730f57d',
              texto: 'Encuentras un derrame en un paso peatonal.',
              correctaId: 'f88013c0-2634-426a-8967-a0fa92835eaf',
              explanation:
                'Señalizar protege a quienes transitan y permite la atención del derrame.',
              opcionesIds: [
                '94ca420c-fe0a-465c-83f6-d9eb3ef09391',
                'e142bb31-244a-432d-a536-a36d9e2d1196',
                'f88013c0-2634-426a-8967-a0fa92835eaf',
              ],
            },
          ],
          opciones: [
            {
              id: '94ca420c-fe0a-465c-83f6-d9eb3ef09391',
              texto: 'Detenerse y avisar',
              consecuencia: 'Evitas exponerte y permites que atiendan el derrame.',
            },
            {
              id: 'e142bb31-244a-432d-a536-a36d9e2d1196',
              texto: 'Revisar el procedimiento',
              consecuencia:
                'Puedes confirmar el paso correcto, pero debes señalizar mientras tanto.',
            },
            {
              id: 'f88013c0-2634-426a-8967-a0fa92835eaf',
              texto: 'Señalizar y reportar',
              consecuencia: 'Proteges a quienes transitan y habilitas una respuesta rápida.',
            },
          ],
        },
        config: {
          passingScore: 2,
          pointsPerHit: 1,
          requireCompletion: true,
        },
        version: '1.1',
        templateId: 'decision_scenario',
      },
    },
  ],
  preguntas: [
    {
      tipo: 'OPCION_UNICA',
      enunciado: '¿Cuál es el primer paso del procedimiento?',
      explicacion: 'Primero detén el equipo para evitar que siga operando.',
      opciones: [
        {
          id: 'a',
          texto: 'Apagar el equipo',
          correcta: true,
        },
        {
          id: 'b',
          texto: 'Bloquear la fuente de energía',
          correcta: false,
        },
        {
          id: 'c',
          texto: 'Verificar que el equipo esté desenergizado',
          correcta: false,
        },
      ],
      segundo: null,
      capsula: 1,
    },
    {
      tipo: 'OPCION_UNICA',
      enunciado: '¿Qué protege la cabeza durante el trabajo?',
      explicacion: 'El casco protege la cabeza contra impactos.',
      opciones: [
        {
          id: 'a',
          texto: 'Casco de seguridad',
          correcta: true,
        },
        {
          id: 'b',
          texto: 'Gafas de seguridad',
          correcta: false,
        },
        {
          id: 'c',
          texto: 'Protectores auditivos',
          correcta: false,
        },
      ],
      segundo: null,
      capsula: null,
    },
    {
      tipo: 'VERDADERO_FALSO',
      enunciado: 'Una salida de emergencia se puede usar para almacenar cajas.',
      explicacion: 'Las salidas deben permanecer libres para permitir una evacuación.',
      opciones: [
        {
          id: 'v',
          texto: 'Verdadero',
          correcta: false,
        },
        {
          id: 'f',
          texto: 'Falso',
          correcta: true,
        },
      ],
      segundo: null,
      capsula: null,
    },
    {
      tipo: 'OPCION_MULTIPLE',
      enunciado: '¿Qué acciones ayudan a responder a una condición de riesgo?',
      explicacion:
        'Detener la tarea y reportar el peligro permiten corregir el riesgo antes de continuar.',
      opciones: [
        {
          id: 'a',
          texto: 'Detener la tarea de forma segura',
          correcta: true,
        },
        {
          id: 'b',
          texto: 'Reportar el riesgo al supervisor',
          correcta: true,
        },
        {
          id: 'c',
          texto: 'Seguir trabajando sin avisar',
          correcta: false,
        },
      ],
      segundo: null,
      capsula: null,
    },
  ],
} as const;
