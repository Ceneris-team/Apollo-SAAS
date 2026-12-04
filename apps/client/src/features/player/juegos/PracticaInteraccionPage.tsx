import { JuegoSchema } from '@apollo/schemas'
import examen from '../../../../../worker/fixtures/examen-seguridad.json'
import { Clasificacion } from './clasificacion/Clasificacion'
import { Emparejar } from './emparejar/Emparejar'
import { Orden } from './orden/Orden'

export default function PracticaInteraccionPage() {
  return (
    <main className="ds-app mx-auto grid min-h-screen max-w-4xl gap-8 p-5">
      <h1 className="text-2xl font-semibold">{examen.titulo}</h1>
      {examen.bloques.map(({ id, juego: datos }) => {
        const juego = JuegoSchema.parse(datos)
        switch (juego.tipo) {
          case 'clasificacion':
            return <Clasificacion key={id} juego={juego} />
          case 'orden':
            return <Orden key={id} juego={juego} />
          case 'emparejar':
            return <Emparejar key={id} juego={juego} />
          default:
            return null
        }
      })}
    </main>
  )
}
