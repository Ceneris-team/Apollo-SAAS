# QA: quita las claves de prueba de un reporte HTML de Playwright (van comprimidas en base64). Uso: py -I enmascarar.py <index.html> <secretos.json>
import sys,re,io,base64,zipfile,json
f,s=sys.argv[1:3];v=set()
def r(x):
    if isinstance(x,str) and len(x)>5: v.add(x)
    elif isinstance(x,(dict,list)): [r(y) for y in (x.values() if isinstance(x,dict) else x)]
r(json.load(open(s,encoding='utf8')))
def limpia(m):
    a=zipfile.ZipFile(io.BytesIO(base64.b64decode(m.group(1))));o=io.BytesIO()
    with zipfile.ZipFile(o,'w',zipfile.ZIP_DEFLATED) as b:
        for i in a.namelist():
            d=a.read(i).decode('utf8')
            for x in sorted(v,key=len,reverse=True): d=d.replace(x,'********')
            b.writestr(i,d)
    return 'data:application/zip;base64,'+base64.b64encode(o.getvalue()).decode()
t=open(f,encoding='utf8').read();open(f,'w',encoding='utf8',newline='').write(re.sub(r'data:application/zip;base64,([A-Za-z0-9+/=]+)',limpia,t))
