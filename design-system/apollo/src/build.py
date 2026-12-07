"""Arma los prototipos: inserta base.css e icons.svg en cada fuente."""
from pathlib import Path
here = Path(__file__).parent
base = (here / 'base.css').read_text(encoding='utf-8')
icons = (here / 'icons.svg').read_text(encoding='utf-8')
for src, out in [('sistema.html', 'prototipo-sistema.html'), ('trabajador.html', 'prototipo-trabajador.html')]:
    p = here / src
    if not p.exists():
        continue
    html = p.read_text(encoding='utf-8').replace('/*BASE*/', base, 1).replace('<!--ICONS-->', icons, 1)
    (here.parent / out).write_text(html, encoding='utf-8')
    print('ok', out, len(html))
