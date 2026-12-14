/*
 * HU-20: convierte un PDF, PPT o PPTX en imágenes WebP por diapositiva.
 * Corre en un proceso aislado (como inspeccionar-material.cjs) para que el
 * renderizado no bloquee la API ni comparta memoria con ella.
 *
 * Uso: node renderizar-diapositivas.mjs <archivo> <extension> <directorio-salida>
 * Escribe <salida>/paginas/<n>-<ancho>.webp y <salida>/texto.json, e imprime en
 * stdout { ok, manifiesto } o { ok: false, motivo }.
 */
import { execFile } from 'node:child_process'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { basename, dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'

const require = createRequire(import.meta.url)

/** Anchos generados: miniatura / redes lentas, vista normal y zoom o pantallas retina. */
export const ANCHOS_BASE = [480, 1280, 2560]
/**
 * DEF-42: versión para ampliar en pantallas de alta densidad (laptop ×2, monitor
 * ×1,5). Sale de una pasada aparte para que los anchos de siempre no cambien de
 * calidad ni de costo, y se codifica rápido: es la más pesada y solo se descarga
 * al ampliar en esas pantallas.
 */
export const ANCHO_DENSO = 5120
/**
 * Con más páginas no se genera la versión densa: el render debe terminar dentro
 * de su tiempo (15 min) en el worker (0,5 vCPU). El visor amplía entonces con la
 * de 2560, como con los renders anteriores a DEF-42.
 */
export const MAX_PAGINAS_DENSAS = 100
export const ANCHOS = [...ANCHOS_BASE, ANCHO_DENSO]
const CALIDAD = { 480: 72, 1280: 80, 2560: 82 }
const CALIDAD_DENSA = 78
const MAX_LADO = 2560
const MAX_PAGINAS = 500
const MAX_TEXTO = 4000
const TIEMPO_CONVERSION = 300_000

class ErrorUsuario extends Error {}

/** PPT/PPTX → PDF con LibreOffice sin interfaz, perfil temporal y sin macros. */
async function aPdf(archivo, salida) {
  const soffice = process.env.SOFFICE_PATH || 'soffice'
  const destino = join(salida, 'pdf')
  await mkdir(destino, { recursive: true })
  try {
    await promisify(execFile)(
      soffice,
      [
        '--headless',
        '--norestore',
        '--nolockcheck',
        '--nodefault',
        '--nofirststartwizard',
        `-env:UserInstallation=${pathToFileURL(join(salida, 'perfil-libreoffice')).href}`,
        '--convert-to',
        'pdf',
        '--outdir',
        destino,
        archivo,
      ],
      { timeout: TIEMPO_CONVERSION, maxBuffer: 1024 * 1024, windowsHide: true },
    )
  } catch (e) {
    if (e.code === 'ENOENT')
      throw new ErrorUsuario(
        'El conversor de presentaciones (LibreOffice) no está instalado en el servidor. Contacta al administrador.',
      )
    if (e.killed)
      throw new ErrorUsuario(
        'La conversión de la presentación excedió el tiempo permitido. Reintenta o divide el archivo.',
      )
    throw new ErrorUsuario('No se pudo convertir la presentación a imágenes.')
  }
  const pdf = (await readdir(destino)).find((n) => n.toLowerCase().endsWith('.pdf'))
  if (!pdf) throw new ErrorUsuario('No se pudo convertir la presentación a imágenes.')
  return join(destino, pdf)
}

export async function renderizar(archivo, extension, salida) {
  const sharp = require('sharp')
  const { createCanvas } = require('@napi-rs/canvas')
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const base = dirname(require.resolve('pdfjs-dist/package.json'))
  sharp.concurrency(2)
  sharp.cache(false)

  const rutaPdf = extension === 'pdf' ? archivo : await aPdf(archivo, salida)
  let documento
  try {
    documento = await pdfjs.getDocument({
      data: new Uint8Array(await readFile(rutaPdf)),
      isEvalSupported: false,
      standardFontDataUrl: join(base, 'standard_fonts') + '/',
      cMapUrl: join(base, 'cmaps') + '/',
      cMapPacked: true,
      verbosity: 0,
    }).promise
  } catch {
    throw new ErrorUsuario('El documento está dañado o protegido con contraseña.')
  }
  const total = documento.numPages
  if (total < 1) throw new ErrorUsuario('El documento no contiene páginas.')
  if (total > MAX_PAGINAS)
    throw new ErrorUsuario(
      `El documento tiene ${total} páginas; el máximo para mostrar es ${MAX_PAGINAS}. Divide el material.`,
    )

  const carpeta = join(salida, 'paginas')
  await mkdir(carpeta, { recursive: true })
  const hojas = []
  const textos = []
  const conDensa = total <= MAX_PAGINAS_DENSAS
  /** Rasteriza la página con el lado mayor en `lado` px, sobre fondo blanco. */
  const rasterizar = async (pagina, lado) => {
    const base1 = pagina.getViewport({ scale: 1 })
    const escala = Math.min(lado / base1.width, lado / base1.height, 20)
    const vista = pagina.getViewport({ scale: escala })
    const ancho = Math.max(1, Math.round(vista.width)),
      alto = Math.max(1, Math.round(vista.height))
    const lienzo = createCanvas(ancho, alto)
    const ctx = lienzo.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, ancho, alto)
    await pagina.render({ canvasContext: ctx, viewport: vista }).promise
    const pixeles = ctx.getImageData(0, 0, ancho, alto).data
    const imagen = sharp(Buffer.from(pixeles.buffer, pixeles.byteOffset, pixeles.byteLength), {
      raw: { width: ancho, height: alto, channels: 4 },
    })
    return { imagen, ancho, alto }
  }
  for (let n = 1; n <= total; n++) {
    const pagina = await documento.getPage(n)
    // El lado mayor queda en 2560 px: nítido al ampliar sin generar imágenes gigantes.
    const { imagen, ancho, alto } = await rasterizar(pagina, MAX_LADO)
    for (const objetivo of ANCHOS_BASE) {
      await imagen
        .clone()
        .resize({ width: Math.min(objetivo, ancho), withoutEnlargement: true })
        .webp({ quality: CALIDAD[objetivo], effort: 4, smartSubsample: true })
        .toFile(join(carpeta, `${n}-${objetivo}.webp`))
    }
    // LQIP: versión diminuta que se muestra al instante mientras llega la buena.
    const lqip = await imagen.clone().resize({ width: 24 }).webp({ quality: 40 }).toBuffer()
    let hoja = { ancho, alto }
    if (conDensa) {
      // DEF-42: lado mayor en 5120 px. Codificación rápida (effort 1, sin smartSubsample):
      // con los ajustes de las demás tardaba ~4 veces más por página.
      const densa = await rasterizar(pagina, ANCHO_DENSO)
      await densa.imagen
        .webp({ quality: CALIDAD_DENSA, effort: 1 })
        .toFile(join(carpeta, `${n}-${ANCHO_DENSO}.webp`))
      hoja = { ancho: densa.ancho, alto: densa.alto }
    }
    hojas.push({
      ...hoja,
      lqip: `data:image/webp;base64,${lqip.toString('base64')}`,
    })

    const contenido = await pagina.getTextContent()
    textos.push(
      contenido.items
        .map((i) => i.str ?? '')
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, MAX_TEXTO),
    )
    pagina.cleanup()
  }
  await documento.destroy()
  await writeFile(join(salida, 'texto.json'), JSON.stringify({ version: 1, paginas: textos }))
  return { version: 1, paginas: total, anchos: conDensa ? ANCHOS : ANCHOS_BASE, hojas }
}

if (process.argv[1] && basename(process.argv[1]) === 'renderizar-diapositivas.mjs') {
  const [archivo, extension, salida] = process.argv.slice(2)
  renderizar(archivo, extension, salida).then(
    (manifiesto) => process.stdout.write(JSON.stringify({ ok: true, manifiesto })),
    (error) =>
      process.stdout.write(
        JSON.stringify({
          ok: false,
          motivo:
            error instanceof ErrorUsuario
              ? error.message
              : 'No se pudo generar las imágenes del documento.',
        }),
      ),
  )
}
