# Quita las claves de prueba de los reportes HTML de Playwright (van dentro de un zip en base64)
import sys,re,io,json,base64,zipfile,glob
s=json.load(open(sys.argv[1]));V=[v.encode() for v in s.values() if isinstance(v,str)]
def limpia(b):
    for v in V: b=b.replace(v,b'***')
    return b
R=re.compile(rb'(data:application/zip;base64,)([A-Za-z0-9+/=]+)')
def zipa(m):
    z=zipfile.ZipFile(io.BytesIO(base64.b64decode(m.group(2))));o=io.BytesIO()
    with zipfile.ZipFile(o,'w',zipfile.ZIP_DEFLATED) as w:
        for n in z.namelist(): w.writestr(n,limpia(z.read(n)))
    return m.group(1)+base64.b64encode(o.getvalue())
for f in glob.glob(sys.argv[2]+'/playwright-*/index.html'):
    b=open(f,'rb').read();c=limpia(R.sub(zipa,b));open(f,'wb').write(c)
    m=R.search(c);z=zipfile.ZipFile(io.BytesIO(base64.b64decode(m.group(2))))
    print(f,'limpio' if not any(v in z.read(n) for n in z.namelist() for v in V) and not any(v in c for v in V) else 'SIGUE')
