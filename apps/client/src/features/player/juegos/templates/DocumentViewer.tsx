import { pdfGame } from '@apollo/schemas'
import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { useEffect, useRef, useState } from 'react'
import { Esqueleto, EstadoCarga } from '../../../../shared/components/ui/Carga'
import type { TemplateProps } from '../engine/TemplateRegistry'

GlobalWorkerOptions.workerSrc = workerUrl

type DocumentStatus = { pdf: PDFDocumentProxy } | { error: true }

export default function DocumentViewer({
  data: input,
  assets: resources,
  config,
  onSubmit,
  borrador,
  alCambiarBorrador,
}: TemplateProps) {
  const { data, assets } = pdfGame.publicSchema.parse({
    data: input,
    assets: resources,
    config,
    templateId: 'document_viewer',
    version: '1.0',
  })

  return (
    <PdfActivity
      title={data.title}
      url={assets[data.documentAsset]}
      expectedPages={data.pages}
      onSubmit={onSubmit}
      paginaInicial={
        typeof (borrador as { pagina?: unknown } | undefined)?.pagina === 'number'
          ? Math.min(data.pages, Math.max(1, Math.floor((borrador as { pagina: number }).pagina)))
          : 1
      }
      alCambiarBorrador={alCambiarBorrador}
    />
  )
}

function PdfActivity({
  title,
  url,
  expectedPages,
  onSubmit,
  paginaInicial,
  alCambiarBorrador,
}: {
  title: string
  url: string
  expectedPages: number
  onSubmit: TemplateProps['onSubmit']
  paginaInicial: number
  alCambiarBorrador?: TemplateProps['alCambiarBorrador']
}) {
  const [documentStatus, setDocumentStatus] = useState<DocumentStatus | null>(null)
  const [page, setPage] = useState(paginaInicial)
  useEffect(() => {
    alCambiarBorrador?.({ pagina: page })
  }, [page, alCambiarBorrador])
  const [renderedPage, setRenderedPage] = useState(0)
  const pdf = documentStatus && 'pdf' in documentStatus ? documentStatus.pdf : null
  const pages = pdf?.numPages ?? 0

  useEffect(() => {
    let active = true
    const task = getDocument({ url, isEvalSupported: false })
    void task.promise.then(
      (pdf) => {
        if (active) setDocumentStatus(pdf.numPages === expectedPages ? { pdf } : { error: true })
      },
      () => {
        if (active) setDocumentStatus({ error: true })
      },
    )
    return () => {
      active = false
      void task.destroy().catch(() => {})
    }
  }, [url, expectedPages])

  useEffect(() => {
    if (pages === 0 || renderedPage !== pages) return
    onSubmit({ lastPage: renderedPage })
  }, [onSubmit, pages, renderedPage])

  return (
    <section className="space-y-4" aria-label={title}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {documentStatus === null && <CargaDocumento mensaje="Cargando PDF…" />}
      {documentStatus && 'error' in documentStatus && (
        <p role="alert">No se pudo abrir el PDF. Verifica que el archivo siga disponible.</p>
      )}
      {pdf && (
        <>
          <PdfPage key={page} pdf={pdf} page={page} onReady={setRenderedPage} />
          <nav aria-label="Páginas del documento" className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className="rounded-md border border-ds-border px-3 py-2 disabled:opacity-50"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Anterior
            </button>
            <span aria-live="polite">
              Página {page} de {pages}
            </span>
            <button
              type="button"
              className="rounded-md border border-ds-border px-3 py-2 disabled:opacity-50"
              disabled={page === pages || renderedPage !== page}
              onClick={() => setPage(page + 1)}
            >
              Siguiente
            </button>
          </nav>
        </>
      )}
    </section>
  )
}

function PdfPage({
  pdf,
  page,
  onReady,
}: {
  pdf: PDFDocumentProxy
  page: number
  onReady: (page: number) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    let active = true
    let renderTask: RenderTask | undefined
    void (async () => {
      if (!canvas || !context) throw new Error('Canvas no disponible.')
      const pdfPage = await pdf.getPage(page)
      if (!active) return

      const base = pdfPage.getViewport({ scale: 1 })
      const viewport = pdfPage.getViewport({
        scale: Math.min(2, 1200 / Math.max(base.width, base.height)),
      })
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      renderTask = pdfPage.render({ canvasContext: context, viewport })
      await renderTask.promise
      if (active) {
        setStatus('ready')
        onReady(page)
      }
    })().catch(() => {
      if (active) setStatus('error')
    })

    return () => {
      active = false
      renderTask?.cancel()
    }
  }, [pdf, page, onReady])

  return (
    <>
      {status === 'loading' && <CargaDocumento mensaje={`Cargando página ${page}…`} />}
      {status === 'error' && <p role="alert">No se pudo mostrar la página {page}.</p>}
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={`Página ${page} del PDF`}
        hidden={status !== 'ready'}
        className="h-auto max-w-full rounded-md border border-ds-border bg-white"
      />
    </>
  )
}

function CargaDocumento({ mensaje }: { mensaje: string }) {
  return (
    <div className="space-y-3">
      <EstadoCarga mensaje={mensaje} />
      <Esqueleto className="aspect-[16/10] max-h-96 w-full" />
    </div>
  )
}
