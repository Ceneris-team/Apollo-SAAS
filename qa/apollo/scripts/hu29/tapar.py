# Tapa la clave de prueba en los reportes HTML de Playwright (zip incrustado) y luego busca secretos en evidencias y scripts.
import json,re,glob,base64,zipfile,io,os
R='C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/';E=R+'03_Evidencias/HU29/R1-148e24f1/'
vals=[]
for n in glob.glob(R+'_local/base/hu29_*.json'):
    s=json.load(open(n,encoding='utf8'));vals+=[v for v in s.values() if isinstance(v,str) and len(v)>7 and v!=s.get('db')]
vals+=[m for v in vals for m in re.findall(r'://[^:]+:([^@]+)@',v)];vals=sorted(set(vals),key=len,reverse=True)
def tapa(b):
    for v in vals: b=b.replace(v.encode(),b'********')
    return b
def malos(n,b):
    r=[n+' CLAVE' for v in vals if v.encode() in b]
    return r+[n+' TOKEN '+m[:12].decode() for p in(rb'eyJ[A-Za-z0-9_-]{20,}\.',rb'Bearer [A-Za-z0-9]{12,}',rb'AKIA[0-9A-Z]{16}') for m in set(re.findall(p,b))]
P=re.compile(rb'(data:application/zip;base64,)([A-Za-z0-9+/=]+)');mal=[];n=0
for f in glob.glob(E+'**/*',recursive=True)+glob.glob(R+'_local/hu29/**/*.cjs',recursive=True)+glob.glob(R+'_local/hu29/*.py'):
    f=f.replace(chr(92),'/')
    if os.path.isdir(f): continue
    n+=1;b=open(f,'rb').read();o=b
    if f.startswith(E) and not f.endswith('.png'):
        b=tapa(b)
        def z(m):
            a=zipfile.ZipFile(io.BytesIO(base64.b64decode(m[2])));q=io.BytesIO();w=zipfile.ZipFile(q,'w',zipfile.ZIP_DEFLATED)
            for i in a.namelist(): w.writestr(i,tapa(a.read(i)))
            w.close();return m[1]+base64.b64encode(q.getvalue())
        b=P.sub(z,b)
        if b!=o: open(f,'wb').write(b)
    mal+=malos(f,b)
    for m in P.finditer(b):
        a=zipfile.ZipFile(io.BytesIO(base64.b64decode(m[2])))
        for i in a.namelist(): mal+=malos(f+'!'+i,a.read(i))
print(n,'archivos;',len(vals),'valores buscados; hallazgos:',mal or 'ninguno')
