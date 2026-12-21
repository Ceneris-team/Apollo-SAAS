// Bedrock simulado (API Converse) para HU-27. Modo en modo.txt:
// ok | una_opcion | cinco | sin_consecuencia | invalido | corrige (1.ª inválida, 2.ª ok) | error
// Cada petición queda en peticiones.jsonl con el modelId de la URL.
const http = require('http2'), fs = require('fs'), path = require('path');
let n = 0;
const op = (i, t, c) => ({ id: 'o' + i, texto: t, ...(c === null ? {} : { consecuencia: c }) });
function escenario(modo, tema) {
  let opciones = [
    op(1, 'Desconectar el equipo y avisar al supervisor', 'El equipo queda fuera de servicio y nadie se expone a una descarga.'),
    op(2, 'Usar el enchufe con cuidado', 'Puedes recibir una descarga eléctrica o provocar un incendio.'),
    op(3, 'Cubrir el enchufe con cinta aislante', 'El daño sigue oculto y otro trabajador puede usarlo sin saberlo.'),
  ];
  if (modo === 'una_opcion') opciones = opciones.slice(0, 1);
  if (modo === 'cinco') opciones = [...opciones, op(4, 'Pedir a un compañero que lo pruebe', 'Expones a otra persona al riesgo.'), op(5, 'Ignorarlo', 'El riesgo sigue presente.')];
  if (modo === 'sin_consecuencia') opciones[1] = op(2, 'Usar el enchufe con cuidado', null);
  const ids = opciones.map(o => o.id);
  return {
    templateId: 'decision_scenario', version: '1.0',
    config: { passingScore: 1, pointsPerHit: 1, requireCompletion: true },
    data: {
      opciones,
      items: [
        { id: 's1', texto: `Situación (${tema.slice(0, 60)}): antes de iniciar la tarea ves un enchufe con la carcasa rota. ¿Qué harías?`, opcionesIds: ids, correctaId: 'o1', explanation: 'Un enchufe dañado debe retirarse de uso y reportarse.' },
        { id: 's2', texto: 'El supervisor no responde y el trabajo es urgente. ¿Qué harías?', opcionesIds: ids.slice(0, Math.max(1, Math.min(ids.length, 3))), correctaId: 'o1', explanation: 'La urgencia no justifica exponerse a una descarga.' },
      ],
    },
  };
}
http.createServer((rq, rs) => {
  if (rq.method !== 'POST') { rs.writeHead(200); return rs.end('ok'); }
  let b = ''; rq.on('data', d => b += d); rq.on('end', () => {
    n++;
    const f = path.join(__dirname, 'modo.txt');
    let modo = fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim() : 'ok';
    const correccion = b.includes('Corrige la salida anterior');
    if (modo === 'corrige') modo = correccion ? 'ok' : 'una_opcion';
    let tema = '';
    try { const m = JSON.parse(b).messages.find(x => x.role === 'user'); tema = JSON.parse(m.content[0].text).tema || ''; } catch { }
    const modelo = decodeURIComponent((rq.url.match(/\/model\/([^/]+)\//) || [])[1] || '');
    fs.appendFileSync(path.join(__dirname, 'peticiones.jsonl'), JSON.stringify({ n, fecha: new Date().toISOString(), modo, modelo, correccion, tema }) + '\n');
    if (modo === 'error') { rs.writeHead(500, { 'content-type': 'application/json', 'x-amzn-errortype': 'InternalServerException' }); return rs.end('{"message":"fallo simulado"}'); }
    const texto = modo === 'invalido' ? 'no soy json' : JSON.stringify(escenario(modo, tema));
    setTimeout(() => {
      rs.writeHead(200, { 'content-type': 'application/json' });
      rs.end(JSON.stringify({ output: { message: { role: 'assistant', content: [{ text: texto }] } }, stopReason: 'end_turn', usage: { inputTokens: 1200, outputTokens: 600, totalTokens: 1800 }, metrics: { latencyMs: 5 } }));
    }, 800);
  });
}).listen(4599, '127.0.0.1', () => console.log('bedrock falso HU-27 en 4599'));
