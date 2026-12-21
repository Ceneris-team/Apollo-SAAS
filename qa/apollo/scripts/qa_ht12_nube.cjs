// QA HT-12 (APO-370) · Nube simulada: S3 (GET/HEAD/PUT), MediaConvert y Transcribe por HTTP, con el SDK real de AWS al otro lado.
// MediaConvert no se ejecuta en AWS: este servidor lee los parámetros que envía el worker y transcodifica con ffmpeg usando esos mismos valores.
// Sin «Rotate» en el trabajo, MediaConvert no gira el video (valor por defecto); por eso ffmpeg corre con -noautorotate.
const http=require('http'),fs=require('fs'),path=require('path'),{spawn}=require('child_process')
const L=path.join(__dirname,'../_local/ht12'),S3=L+'/s3',PUERTO=+(process.env.HT12_NUBE||4612)
const estado={jobs:{},orden:[],transcribe:{},modo:'ffmpeg',pedidosGet:0}
const ruta=(b,k)=>path.join(S3,b,k)
const ff=(a)=>new Promise((ok,no)=>{const p=spawn('ffmpeg',['-y','-v','error',...a]);let e='';p.stderr.on('data',d=>e+=d);p.on('close',c=>c?no(Error(e.slice(0,800))):ok())})
const deS3=u=>{const m=/^s3:\/\/([^/]+)\/(.+)$/.exec(u);return ruta(m[1],m[2])}
async function transcodificar(j){
  const s=j.settings,ent=deS3(s.inputs[0].fileInput),gira=s.inputs[0].videoSelector?.rotate==='AUTO'
  for(const g of s.outputGroups){const t=g.outputGroupSettings
    if(t.type==='HLS_GROUP_SETTINGS'){const h=t.hlsGroupSettings,dest=deS3(h.destination);fs.mkdirSync(path.dirname(dest),{recursive:true});let m='#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-INDEPENDENT-SEGMENTS\n'
      for(const o of g.outputs){const v=o.videoDescription,q=v.codecSettings.h264Settings,k=q.bitrate/1000,a=o.audioDescriptions?.[0]?.codecSettings.aacSettings
        await ff([...(gira?[]:['-noautorotate']),'-i',ent,'-map','0:v:0',...(a?['-map','0:a:0','-c:a','aac','-b:a',a.bitrate/1000+'k','-ar',a.sampleRate,'-ac','2']:[]),'-vf',`scale=${v.width}:${v.height}:force_original_aspect_ratio=decrease,pad=${v.width}:${v.height}:(ow-iw)/2:(oh-ih)/2,setsar=1`,'-c:v','libx264','-preset','veryfast','-profile:v','main','-pix_fmt','yuv420p','-b:v',k+'k','-minrate',k+'k','-maxrate',k+'k','-bufsize',k+'k','-x264-params','nal-hrd=cbr:force-cfr=1','-force_key_frames',`expr:gte(t,n_forced*${q.gopSize})`,'-f','hls','-hls_time',h.segmentLength,'-hls_playlist_type','vod','-hls_segment_filename',dest+o.nameModifier+'_%05d.ts',dest+o.nameModifier+'.m3u8'])
        m+=`#EXT-X-STREAM-INF:BANDWIDTH=${Math.round((q.bitrate+(a?.bitrate||0))*1.1)},AVERAGE-BANDWIDTH=${Math.round((q.bitrate+(a?.bitrate||0))*1.07)},RESOLUTION=${v.width}x${v.height},CODECS="avc1.4d401f${a?',mp4a.40.2':''}"\n${path.basename(dest)+o.nameModifier}.m3u8\n`}
      fs.writeFileSync(dest+'.m3u8',m)}
    else for(const o of g.outputs){const dest=deS3(t.fileGroupSettings.destination)+o.nameModifier;fs.mkdirSync(path.dirname(dest),{recursive:true})
      if(o.videoDescription)await ff([...(gira?[]:['-noautorotate']),'-i',ent,'-frames:v','1','-q:v','3',dest+'.0000000.jpg'])
      else{const w=o.audioDescriptions[0].codecSettings.wavSettings;await ff(['-i',ent,'-vn','-ac',w.channels,'-ar',w.sampleRate,'-c:a','pcm_s16le',dest+'.wav'])}}}
}
const json=(r,c,o)=>{r.writeHead(c,{'content-type':'application/json'});r.end(JSON.stringify(o))}
const srv=http.createServer(async(q,r)=>{try{
  const u=new URL(q.url,'http://x'),b=Buffer.concat(await q.toArray()),host=q.headers.host||''
  if(u.pathname==='/__estado')return json(r,200,estado)
  if(u.pathname==='/__modo'){Object.assign(estado,JSON.parse(b));return json(r,200,{})}
  if(u.pathname==='/__limpiar'){estado.jobs={};estado.orden=[];estado.transcribe={};estado.pedidosGet=0;return json(r,200,{})}
  const t=q.headers['x-amz-target']
  if(t?.startsWith('Transcribe.')){const d=JSON.parse(b),n=d.TranscriptionJobName;if(t.endsWith('StartTranscriptionJob')){estado.transcribe[n]=d;return json(r,200,{TranscriptionJob:{TranscriptionJobName:n,TranscriptionJobStatus:'IN_PROGRESS'}})}
    if(!estado.transcribe[n]){const ex=estado.trInexistente||'NotFoundException';r.writeHead(400,{'content-type':'application/x-amz-json-1.1','x-amzn-errortype':ex});return r.end(JSON.stringify({__type:ex,Message:"The requested job couldn't be found."}))}
    return json(r,200,{TranscriptionJob:{TranscriptionJobName:n,TranscriptionJobStatus:'IN_PROGRESS'}})}
  if(u.pathname.startsWith('/2017-08-29/')){const p=u.pathname.slice(12)
    if(p.startsWith('endpoints'))return json(r,200,{endpoints:[{url:`http://127.0.0.1:${PUERTO}`}]})
    if(p==='jobs'&&q.method==='POST'){const d=JSON.parse(b)
      if(estado.modo==='rechaza'){r.writeHead(400,{'content-type':'application/json','x-amzn-errortype':'BadRequestException'});return r.end(JSON.stringify({message:'/outputGroups: rechazado por la simulación'}))}
      const ya=estado.orden.find(i=>estado.jobs[i].token===d.clientRequestToken);if(ya)return json(r,201,{job:{id:ya,status:estado.jobs[ya].status}})
      const id=`qa-${Date.now()}-${estado.orden.length+1}`,j=estado.jobs[id]={id,token:d.clientRequestToken,rol:d.role,settings:d.settings,meta:d.userMetadata,status:'PROGRESSING',creado:Date.now()};estado.orden.push(id)
      if(estado.modo==='ffmpeg')transcodificar(j).then(()=>j.status='COMPLETE',e=>{j.status='ERROR';j.error=e.message})
      else if(estado.modo==='falla')j.status='ERROR';else if(estado.modo==='vacio')j.status='COMPLETE'
      return json(r,201,{job:{id,status:'SUBMITTED'}})}
    if(p.startsWith('jobs/')){estado.pedidosGet++;const j=estado.jobs[decodeURIComponent(p.slice(5))]
      if(!j||estado.modo==='sinjob'){r.writeHead(404,{'content-type':'application/json','x-amzn-errortype':'NotFoundException'});return r.end(JSON.stringify({message:'Job not found'}))}
      return json(r,200,{job:{id:j.id,status:j.status}})}}
  // S3 (bucket en el host)
  const f=ruta(host.split('.')[0],decodeURIComponent(u.pathname.slice(1)))
  if(estado.s3Falla>0){estado.s3Falla--;r.writeHead(403);return r.end()}
  if(q.method==='PUT'){fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,b);r.writeHead(200);return r.end()}
  if(!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404,{'content-type':'application/xml'});return r.end(q.method==='HEAD'?undefined:'<Error><Code>NoSuchKey</Code></Error>')}
  r.writeHead(200,{'content-length':fs.statSync(f).size});if(q.method==='HEAD')return r.end();fs.createReadStream(f).pipe(r)
}catch(e){console.error(e);r.writeHead(500);r.end(String(e))}})
module.exports={srv,estado,L,S3,PUERTO}
if(require.main===module)srv.listen(PUERTO,'127.0.0.1',()=>console.log('nube en',PUERTO))
