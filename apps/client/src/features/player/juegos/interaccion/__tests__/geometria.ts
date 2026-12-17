import { vi } from 'vitest'

export function simularGeometria() {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const x =
      this.classList.contains('ht18-destino') || this.classList.contains('ht18-columna-destino')
        ? 180
        : 0
    const y =
      (this.querySelector('button')?.textContent ?? this.textContent) === 'Columna B' ? 70 : 0
    return new DOMRect(x, y, 120, 48)
  })
}
