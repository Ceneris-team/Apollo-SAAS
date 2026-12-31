import json,glob,re,base64,zipfile,io,os
cl=set()
for f in glob.glob('../base/hu73r2_*.json'):
  j=json.load(open(f,encoding='utf8'));cl|={j['clave'],re.search(r':([^:@/]+)@',j['run']).group(1),re.search(r':([^:@/]+)@',j['admin']).group(1)}
cl={c.encode() for c in cl if len(c)>9};n=m=0
for d,_,fs in os.walk('../../03_Evidencias/HU73/R2-5190953c'):
  for f in fs:
    if f.endswith('.png'):continue
    p=os.path.join(d,f);b=open(p,'rb').read();t=[b];n+=1;i=b.find(b'data:application/zip;base64,')
    if i>=0:
      i+=28;e=min(x for x in(b.find(b'"',i),b.find(b'<',i),b.find(b"'",i),len(b))if x>=0);z=zipfile.ZipFile(io.BytesIO(base64.b64decode(b[i:e])));t+=[z.read(k) for k in z.namelist()]
    if any(c in x for c in cl for x in t):print('SECRETO',p);m+=1
    if any(b'$argon2' in x for x in t):print('hash?',p)
print('archivos',n,'con secretos',m)
