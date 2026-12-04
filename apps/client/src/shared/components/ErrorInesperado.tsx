/** HT-25: pantalla que reemplaza a la página en blanco cuando React no puede dibujar la vista. */
export function ErrorInesperado() {
  return (
    <main className="ds-app grid min-h-screen place-items-center p-6" role="alert">
      <div className="max-w-md space-y-4 text-center">
        <h1 className="text-xl font-semibold">Algo salió mal</h1>
        <p className="text-sm opacity-80">
          Ocurrió un error inesperado y el equipo ya fue notificado. Recarga la página para
          continuar; si el problema persiste, contacta al administrador.
        </p>
        <button
          type="button"
          className="rounded-md border px-4 py-2 text-sm font-medium"
          onClick={() => window.location.reload()}
        >
          Recargar la página
        </button>
      </div>
    </main>
  )
}
