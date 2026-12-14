import { useEffect } from 'react'

export function useCelebrarCertificado(codigoVisible: string | undefined) {
  useEffect(() => {
    if (!codigoVisible || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const canvas = document.createElement('canvas')
    canvas.className = 'cert-confeti'
    canvas.setAttribute('aria-hidden', 'true')
    let cancelar = false
    let intervalo: number | undefined
    let limite: number | undefined
    let limpiar: (() => void) | undefined

    void import('canvas-confetti')
      .then(({ default: confetti }) => {
        if (cancelar) return
        document.body.append(canvas)
        const disparar = confetti.create(canvas, { resize: true, disableForReducedMotion: true })
        limpiar = () => disparar.reset()
        const duracion = 5000
        const fin = performance.now() + duracion
        function lanzar() {
          const restante = Math.max(0, fin - performance.now())
          const cantidad = Math.ceil(36 * (restante / duracion))
          if (cantidad === 0) return
          for (const x of [0.13, 0.73]) {
            void disparar({
              startVelocity: 30,
              spread: 360,
              ticks: 60,
              particleCount: cantidad,
              origin: { x: x + Math.random() * 0.14, y: Math.random() * 0.65 },
            })
          }
        }
        lanzar()
        intervalo = window.setInterval(lanzar, 250)
        limite = window.setTimeout(detener, duracion)
      })
      .catch(detener)

    function detener() {
      window.clearInterval(intervalo)
      window.clearTimeout(limite)
      limpiar?.()
      canvas.remove()
    }

    return () => {
      cancelar = true
      detener()
    }
  }, [codigoVisible])
}
