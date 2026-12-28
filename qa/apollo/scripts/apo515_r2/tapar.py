# Tapa las claves de prueba en las evidencias de la ronda (también dentro del zip del reporte) y busca secretos en evidencias y scripts. Se ejecuta en la raíz del repo.
import json,re,glob,base64,zipfile,io,os
R='qa/apollo/';E=R+'03_Evidencias/HU19/APO-515_R2-184f83e2/';vals=set()
for f in glob.glob(R+'_local/base/apo515_r2_*.json')+glob.glob(R+'_local/apo515-r2/*/apo515.json'):
    for k,v in json.load(open(f,encoding='utf8')).items():
        if isinstance(v,str) and re.search('clave|jwt|admin|run|pass|secret|url|super',k,re.I): vals|={v}|set(re.findall(r'://[^:]+:([^@]+)@',v))
vals=sorted((v for v in vals if len(v)>7 and not v.startswith('apollo_qa')),key=len,reverse=True)
def tapa(b):
    for v in vals: b=b.replace(v.encode(),b'********')
    return b
def malos(n,b):
    return [n+' CLAVE' for v in vals if v.encode() in b]+[n+' TOKEN' for p in(rb'eyJ[A-Za-z0-9_-]{20,}\.',rb'Bearer [A-Za-z0-9]{12,}',rb'AKIA[0-9A-Z]{16}',rb'postgres(?:ql)?://[^:\s"]+:[^*@\s"]+@') if re.search(p,b)]
P=re.compile(rb'(data:application/zip;base64,)([A-Za-z0-9+/=]+)');mal=[];n=zs=0
for f in glob.glob(E+'**/*',recursive=True)+glob.glob(R+'scripts/apo515_r2/*')+glob.glob(R+'_trabajo/APO-515*'):
    if os.path.isdir(f): continue
    f=f.replace(chr(92),'/');n+=1;b=o=open(f,'rb').read()
    if f.startswith(E) and not f.endswith('.png'):
        b=tapa(b)
        def z(m):
            a=zipfile.ZipFile(io.BytesIO(base64.b64decode(m[2])));q=io.BytesIO();w=zipfile.ZipFile(q,'w',zipfile.ZIP_DEFLATED)
            for i in a.namelist(): w.writestr(i,tapa(a.read(i)))
            w.close();return m[1]+base64.b64encode(q.getvalue())
        b=P.sub(z,b)
        if b!=o: open(f,'wb').write(b)
    mal+=malos(f,b)
    if f.endswith('.zip'):
        a=zipfile.ZipFile(f);mal+=[x for i in a.namelist() for x in malos(f+'!'+i,a.read(i))]
    for m in P.finditer(b):
        a=zipfile.ZipFile(io.BytesIO(base64.b64decode(m[2])));zs+=1
        for i in a.namelist():
            t=a.read(i);mal+=malos(f+'!'+i,t)
            mal+=[f'{f}!{i} escrito: {len(x)} caracteres' for x in set(re.findall(rb'Fill \\?"([^"\\]{8,60})',t)) if x!=b'********' and x!=b'qa-apo515-a']
print(n,'archivos ·',zs,'zip ·',len(vals),'valores buscados · hallazgos:',mal or 'ninguno')
