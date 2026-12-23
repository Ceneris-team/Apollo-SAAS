// QA HT-13 (APO-375) · Nube simulada: S3, MediaConvert (solo publica los archivos esperados) y Transcribe, por HTTP, con el SDK real de AWS al otro lado.
// Como AWS, Transcribe conserva los trabajos por nombre: un nombre repetido da ConflictException y un trabajo FAILED sigue FAILED.
const http=require('http'),fs=require('fs'),path=require('path'),{L,K}=require('./qa_ht13_env.cjs'),S3=L+'/s3'
const base=()=>({trabajos:{},inicios:[],consultas:0,descargas:0,mc:{},plan:[],inexistente:'NotFoundException',falloInicio:null,falloConsulta:null,falloConsultaVeces:0,s3Falla:0,resultado:null,crudo:null});let e=base()
const json=(r,c,o,t)=>{r.writeHead(c,{'content-type':'application/x-amz-json-1.1',...(t?{'x-amzn-errortype':t}:{})});r.end(JSON.stringify(o))},err=(r,t,m='simulado')=>json(r,400,{__type:t,Message:m},t)
const srv=http.createServer(async(q,r)=>{try{const u=new URL(q.url,'http://x'),b=Buffer.concat(await q.toArray()),t=q.headers['x-amz-target']
 if(u.pathname==='/__estado')return json(r,200,e);if(u.pathname==='/__modo'){Object.assign(e,JSON.parse(b));return json(r,200,{})}if(u.pathname==='/__limpiar'){e=base();return json(r,200,{})}
 if(t?.startsWith('Transcribe.')){const d=JSON.parse(b),n=d.TranscriptionJobName
  const pub=j=>({TranscriptionJob:{TranscriptionJobName:n,TranscriptionJobStatus:j.estado,LanguageCode:j.d.LanguageCode,...(j.estado==='FAILED'?{FailureReason:'The media format that you specified does not match the detected media format.'}:{}),...(j.estado==='COMPLETED'?{Transcript:{TranscriptFileUri:`https://s3.us-east-1.amazonaws.com/${j.d.OutputBucketName}/${j.d.OutputKey}`}}:{})}})
  if(t.endsWith('StartTranscriptionJob')){if(e.falloInicio){e.inicios.push({n,rechazado:e.falloInicio});return err(r,e.falloInicio)}if(e.trabajos[n])return err(r,'ConflictException','The requested job name already exists.')
   const j=e.trabajos[n]={d,estado:'IN_PROGRESS',fin:e.plan.shift()||'COMPLETED'};e.inicios.push({n,media:d.Media.MediaFileUri,formato:d.MediaFormat,idioma:d.LanguageCode});return json(r,200,pub(j))}
  e.consultas++;if(e.falloConsulta&&e.falloConsultaVeces>0){e.falloConsultaVeces--;return err(r,e.falloConsulta)}
  const j=e.trabajos[n];if(!j)return err(r,e.inexistente,"The requested job couldn't be found. Check the job name and try your request again.")
  if(j.estado==='IN_PROGRESS'&&j.fin!=='IN_PROGRESS'){j.estado=j.fin;if(j.fin==='COMPLETED'){const f=path.join(S3,d.x||'',j.d.OutputBucketName,j.d.OutputKey);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,e.crudo??JSON.stringify({jobName:n,accountId:'000000000000',status:'COMPLETED',results:e.resultado}))}}
  return json(r,200,pub(j))}
 if(u.pathname.startsWith('/2017-08-29/')){const p=u.pathname.slice(12),js=(c,o)=>{r.writeHead(c,{'content-type':'application/json'});r.end(JSON.stringify(o))}
  if(p.startsWith('endpoints'))return js(200,{endpoints:[{url:'http://127.0.0.1:'+(4613+K)}]})
  if(p==='jobs'){const d=JSON.parse(b),id='qa-'+(Object.keys(e.mc).length+1);e.mc[id]=d;for(const g of d.settings.outputGroups){const s=g.outputGroupSettings,w=(uri,x)=>{const m=/^s3:\/\/([^/]+)\/(.+)$/.exec(uri+x),f=path.join(S3,m[1],m[2]);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,'simulado')}
    if(s.hlsGroupSettings)w(s.hlsGroupSettings.destination,'.m3u8');else for(const o of g.outputs)w(s.fileGroupSettings.destination+o.nameModifier,o.videoDescription?'.0000000.jpg':'.wav')}return js(201,{job:{id,status:'SUBMITTED'}})}
  return js(200,{job:{id:p.slice(5),status:'COMPLETE'}})}
 const f=path.join(S3,(q.headers.host||'').split('.')[0],decodeURIComponent(u.pathname.slice(1)))
 if(q.method==='GET'&&f.includes('transcripciones')){e.descargas++;if(e.s3Falla>0){e.s3Falla--;r.writeHead(403,{'content-type':'application/xml'});return r.end('<Error><Code>AccessDenied</Code><Message>Access Denied</Message></Error>')}}
 if(!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404,{'content-type':'application/xml'});return r.end(q.method==='HEAD'?undefined:'<Error><Code>NoSuchKey</Code></Error>')}
 r.writeHead(200,{'content-length':fs.statSync(f).size});if(q.method==='HEAD')return r.end();fs.createReadStream(f).pipe(r)
}catch(x){console.error(x);r.writeHead(500);r.end()}})
srv.listen(4613+K,'127.0.0.1',()=>console.log('nube en '+(4613+K)))
