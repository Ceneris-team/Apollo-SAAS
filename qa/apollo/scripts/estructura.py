"""CP-188 / CP-189: estructura del workspace del clon limpio. Uso: py -I estructura.py <repo> <salida>"""
import json, os, re, subprocess, sys

repo, salida = sys.argv[1], sys.argv[2]
os.chdir(repo)
out = []
p_ = out.append
sha = subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip()
p_(f"# CP-188 / CP-189 · Estructura del workspace · clon limpio de origin/dev @ {sha}\n")
for f in ['pnpm-workspace.yaml', 'turbo.json']:
    p_(f"## {f}\n" + open(f, encoding='utf-8').read())
dirs = [a + '/' + b for a in ['apps', 'packages', 'infra'] for b in sorted(os.listdir(a))
        if os.path.isfile(os.path.join(a, b, 'package.json'))]
p_("## Proyectos del workspace")
p_("carpeta | name | build | lint | test | depende de @apollo/*")
for d in dirs:
    p = json.load(open(os.path.join(d, 'package.json'), encoding='utf-8'))
    s = p.get('scripts', {})
    deps = {**p.get('dependencies', {}), **p.get('devDependencies', {})}
    si = lambda k: 'sí' if k in s else 'NO'
    p_(f"{d} | {p['name']} | {si('build')} | {si('lint')} | {si('test')} | "
       f"{', '.join(k for k in deps if k.startswith('@apollo')) or '-'}")
p_("\n## Importaciones reales de paquetes compartidos (código .ts/.tsx, sin node_modules, dist ni generated)")
pat = re.compile(r"from\s+'(@apollo/[a-z-]+)[^']*'")
uso = {}
for d in dirs:
    for root, ds, fs in os.walk(d):
        ds[:] = [x for x in ds if x not in ('node_modules', 'dist', 'generated')]
        for fn in fs:
            if fn.endswith(('.ts', '.tsx')):
                t = open(os.path.join(root, fn), encoding='utf-8').read()
                for m in set(pat.findall(t)):
                    uso.setdefault(m, {}).setdefault(d, 0)
                    uso[m][d] += 1
for pkg in ['@apollo/schemas', '@apollo/ui', '@apollo/game-templates', '@apollo/shared']:
    p_(f"{pkg}: " + (', '.join(f'{k} ({v} archivos)' for k, v in sorted(uso.get(pkg, {}).items()))
                     or 'SIN CONSUMIDORES'))
p_("\n## Workers: dos puntos de entrada")
p_("apps/worker/src: " + str(sorted(os.listdir('apps/worker/src'))))
p_("apps/api/package.json start:worker = " +
   json.load(open('apps/api/package.json', encoding='utf-8'))['scripts'].get('start:worker', '-'))
p_("apps/api/src/worker.ts:\n" + open('apps/api/src/worker.ts', encoding='utf-8').read())
open(salida, 'w', encoding='utf-8').write('\n'.join(out) + '\n')
print('\n'.join(out[out.index("## Proyectos del workspace"):]))
