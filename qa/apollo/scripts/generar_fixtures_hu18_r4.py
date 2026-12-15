# QA HU-18 (APO-88) ronda 4 · archivos del re-testing de DEF-63, DEF-64 y DEF-65 (CP-415, CP-416).
# Uso: py -I generar_fixtures_hu18_r4.py <carpeta>   (no pisa los archivos que ya existen, p. ej. los originales de la R3)
import importlib.util, os, sys

ruta = os.path.join(os.path.dirname(os.path.abspath(__file__)), "generar_fixtures_hu18_r3.py")
espec = importlib.util.spec_from_file_location("r3", ruta)
r3 = importlib.util.module_from_spec(espec)
espec.loader.exec_module(r3)
MiB = 1024 * 1024
plan = {
    "pptx-bomba-5gb.pptx": lambda n: r3.pptx(n, 5 * 1024 * MiB, bomba=True),
    "pptx-bomba-1_9gb.pptx": lambda n: r3.pptx(n, 1945 * MiB, bomba=True),
    "una-diapositiva.pptx": lambda n: r3.pptx(n, 0, diapositivas=1),
    "una-pagina.pdf": lambda n: r3.pdf(n, 300_000),
}
for nombre, crear in plan.items():
    p = os.path.join(r3.OUT, nombre)
    existe = os.path.exists(p)
    if not existe:
        crear(nombre)
    print(f"{nombre}\t{os.path.getsize(p)}\t{'R3 original' if existe else 'generado'}")

# CP-618 · variantes válidas del ZIP: comentario final y tamaños en descriptor de datos (escritura en flujo).
import io, zipfile


class SoloEscritura(io.RawIOBase):
    """Salida sin seek: zipfile deja los tamaños en el descriptor de datos, no en la cabecera local."""
    def __init__(self, f): self.f = f
    def writable(self): return True
    def write(self, b): return self.f.write(b)


base = os.path.join(r3.OUT, "una-diapositiva.pptx")
for nombre, flujo in (("pptx-comentario.pptx", False), ("pptx-descriptor.pptx", True)):
    p = os.path.join(r3.OUT, nombre)
    with zipfile.ZipFile(base) as o, open(p, "wb") as f, zipfile.ZipFile(SoloEscritura(f) if flujo else f, "w", zipfile.ZIP_DEFLATED) as z:
        for i in o.infolist():
            z.writestr(i.filename, o.read(i))
        if not flujo:
            z.comment = b"Comentario QA " * 200
    with zipfile.ZipFile(p) as z:
        bits = {i.flag_bits & 8 for i in z.infolist()}
        print(f"{nombre}\t{os.path.getsize(p)}\tcomentario={len(z.comment)} descriptor={bits == {8}}")
