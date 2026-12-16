// QA HU-60 (APO-273) · API real + PostgreSQL real. Uso: jest -c qa/apollo/scripts/qa_hu60.config.cjs
const L = require('./qa_hu60_lib.cjs')
const { MB10, sharp, login, pedir, aceptar, foto, rellenar, enviar, sql, fila, rechazar, limpiar, Client, sec } = L
const CONS = '/perfil/consentimiento-biometrico'
let rojo, verde, azul, tres
async function trabajador(u, sub) { const cookie = await login(u, sub); expect((await aceptar(cookie)).status).toBe(200); return cookie }
const color = async (b) => (await sharp(b).stats()).channels.map((c) => Math.round(c.mean))
const cerca = (a, b) => a.forEach((v, i) => expect(Math.abs(v - b[i])).toBeLessThan(6))
beforeAll(async () => {
  await limpiar()
  ;[rojo, verde, azul] = await Promise.all(['#ff0000', '#00ff00', '#0000ff'].map((c) => foto(c)))
  tres = { anverso: rojo, reverso: verde, selfie: azul }
})

describe('HU-60 · Subir documento de identidad y selfie', () => {
  describe('CP-500 · Subir sin consentimiento', () => {
    it('responde 403 en español y no guarda fotos', async () => {
      const c = await login('trab1'); const r = await enviar(c, tres)
      expect(r.status).toBe(403); expect(r.cuerpo.message).toMatch(/consentimiento/i); expect(await fila('trab1')).toHaveLength(0)
    })
  })
  describe('CP-501 · Registro del consentimiento', () => {
    let c, aviso
    beforeAll(async () => { c = await login('trab2'); aviso = (await pedir('GET', CONS, { cookie: c })).cuerpo })
    it('antes de aceptar no hay fecha ni envío y el texto nombra documento, selfie y datos biométricos', () => {
      expect(aviso).toMatchObject({ aceptadoEn: null, envio: null }); expect(aviso.texto).toMatch(/documento de identidad.*selfie.*biométricos/)
    })
    it.each([[{}], [{ acepto: false }], [{ acepto: 'true' }], [{ acepto: 1 }]])('rechaza %j con 400', async (json) => {
      expect((await pedir('PUT', CONS, { cookie: c, json: { version: aviso.version, ...json } })).status).toBe(400)
    })
    it('rechaza una versión anterior del texto con 409', async () => { expect((await pedir('PUT', CONS, { cookie: c, json: { acepto: true, version: 'vieja' } })).status).toBe(409) })
    it('guarda texto, versión y fecha; repetir (también en paralelo) conserva la fecha original', async () => {
      const rs = await Promise.all([1, 2, 3, 4].map(() => aceptar(c))); rs.forEach((r) => expect(r.status).toBe(200))
      await new Promise((r) => setTimeout(r, 30)); const otra = await aceptar(c); expect(otra.cuerpo.aceptadoEn).toBe(rs[0].cuerpo.aceptadoEn)
      const f = (await sql(`select c.* from consentimientos_biometricos c join usuarios u on u.id=c.usuario_id where usuario='trab2'`)).rows
      expect(f).toHaveLength(1); expect(f[0].texto).toBe(aviso.texto); expect(f[0].version).toBe(aviso.version)
    })
  })
  describe('CP-505 · Límite de 10 MB por foto', () => {
    it.each(['anverso', 'reverso', 'selfie'])('%s de 10 MB + 1 byte: 413 y no guarda', async (campo) => {
      const c = await trabajador('trab3'); const r = await enviar(c, { ...tres, [campo]: rellenar(rojo, MB10 + 1) })
      expect(r.status).toBe(413); expect(await fila('trab3')).toHaveLength(0)
    })
    it('el mensaje del 413 está en español y dice el límite', async () => {
      const r = await enviar(await trabajador('trab3'), { ...tres, selfie: rellenar(rojo, MB10 + 1) }); expect(r.cuerpo.message).toMatch(/10 MB/)
    })
    it('las 3 fotos de exactamente 10 MB a la vez se guardan', async () => {
      const r = await enviar(await trabajador('trab4'), Object.fromEntries(Object.entries(tres).map(([k, b]) => [k, rellenar(b, MB10)])))
      expect(r.status).toBe(201); expect(r.cuerpo.envio.estado).toBe('PENDIENTE')
    })
  })
  describe('CP-507 · Archivos no válidos o incompletos', () => {
    let c; beforeAll(async () => { c = await trabajador('trab5') }); afterEach(async () => expect(await fila('trab5')).toHaveLength(0))
    it('foto vacía: 400', async () => { expect((await enviar(c, { ...tres, selfie: Buffer.alloc(0) })).status).toBe(400) })
    it('PDF con extensión .jpg: 400 y dice qué foto es', async () => { const r = await enviar(c, { ...tres, anverso: Buffer.from('%PDF-1.7 prueba') }); expect(r.status).toBe(400); expect(r.cuerpo.message).toMatch(/anverso/) })
    it('GIF: 400', async () => { expect((await enviar(c, { ...tres, reverso: await foto('#fff', { formato: 'gif' }) })).status).toBe(400) })
    it('SVG: 400', async () => { expect((await enviar(c, { ...tres, reverso: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>') })).status).toBe(400) })
    it('JPG truncado: 400', async () => { const b = await sharp({ create: { width: 900, height: 900, channels: 3, background: '#888', noise: { type: 'gaussian', mean: 120, sigma: 40 } } }).jpeg().toBuffer(); expect((await enviar(c, { ...tres, reverso: b.subarray(0, b.length / 2) })).status).toBe(400) })
    it.each(['anverso', 'reverso', 'selfie'])('falta %s: 400', async (campo) => { const f = { ...tres }; delete f[campo]; expect((await enviar(c, f)).status).toBe(400) })
    it('dos archivos en el mismo campo: 400', async () => { expect((await enviar(c, { anverso: rojo, reverso: verde, selfie: [azul, azul] })).status).toBe(400) })
    it('campo desconocido: 400', async () => { expect((await enviar(c, { anverso: rojo, reverso: verde, otro: azul })).status).toBe(400) })
    it('sin cuerpo: 400', async () => { expect((await pedir('POST', '/perfil/identidad', { cookie: c })).status).toBe(400) })
  })
  describe('CP-508 · Formatos y fotos de celular', () => {
    it('acepta JPG, PNG y WebP en el mismo envío', async () => {
      const r = await enviar(await trabajador('trab6'), { anverso: rojo, reverso: await foto('#00ff00', { formato: 'png' }), selfie: await foto('#0000ff', { formato: 'webp' }) }); expect(r.status).toBe(201)
    })
    it('corrige la orientación y elimina EXIF/GPS', async () => {
      const b = await sharp(rojo).withExif({ IFD0: { Copyright: 'QA' }, IFD3: { GPSLatitudeRef: 'S', GPSLatitude: '12/1 3/1 0/1' } }).withMetadata({ orientation: 6 }).jpeg().toBuffer()
      expect((await sharp(b).metadata()).orientation).toBe(6)
      expect((await enviar(await trabajador('trab7'), { ...tres, anverso: b })).status).toBe(201)
      const m = await sharp((await fila('trab7'))[0].anverso).metadata(); expect(m.exif).toBeUndefined(); expect([m.width, m.height]).toEqual([500, 800])
    })
    it('foto de 50 MP (8160×6120) se guarda', async () => { expect((await enviar(await trabajador('trab8'), { ...tres, selfie: await foto('#0000ff', { w: 8160, h: 6120 }) })).status).toBe(201) })
    it.each([['108 MP', 12000, 9000], ['200 MP', 16320, 12240]])('foto JPG de %s y menos de 10 MB se guarda', async (_, w, h) => {
      const b = await foto('#0000ff', { w, h }); expect(b.length).toBeLessThan(MB10)
      const r = await enviar(await trabajador('trab9'), { ...tres, anverso: b }); await sql(`delete from envios_identidad where usuario_id=(select id from usuarios where usuario='trab9')`)
      expect({ status: r.status, mensaje: r.cuerpo.message }).toEqual({ status: 201, mensaje: undefined })
    })
  })
  describe('CP-509 · Cada foto queda en su campo', () => {
    it('guarda anverso, reverso y selfie sin cruzarlos y responde solo metadatos', async () => {
      const r = await enviar(await trabajador('trab10'), { selfie: azul, anverso: rojo, reverso: verde }); expect(r.status).toBe(201)
      expect(Object.keys(r.cuerpo).sort()).toEqual(['aceptadoEn', 'envio', 'texto', 'version']); expect(Object.keys(r.cuerpo.envio).sort()).toEqual(['enviadoEn', 'estado', 'motivoRechazo'])
      expect(r.headers.get('cache-control')).toBe('no-store')
      const [f] = await fila('trab10'); cerca(await color(f.anverso), [254, 0, 0]); cerca(await color(f.reverso), [0, 255, 1]); cerca(await color(f.selfie), [0, 0, 254]); expect(f.estado).toBe('PENDIENTE')
    })
  })
  describe('CP-510 · Envío simultáneo', () => {
    it('cinco envíos a la vez dejan un solo registro', async () => {
      const c = await trabajador('trab11'); const s = (await Promise.all([1, 2, 3, 4, 5].map(() => enviar(c, tres)))).map((r) => r.status).sort()
      expect(s).toEqual([201, 409, 409, 409, 409]); expect(await fila('trab11')).toHaveLength(1)
    })
    it('dos reenvíos a la vez tras un rechazo: uno gana y el otro recibe 409', async () => {
      await rechazar('trab11', 'Borroso'); const c = await login('trab11'); const s = (await Promise.all([1, 2].map(() => enviar(c, tres)))).map((r) => r.status).sort(); expect(s).toEqual([201, 409])
    })
  })
  describe('CP-513 · Reenvío tras el rechazo (API)', () => {
    it('muestra el motivo, reemplaza las 3 fotos, vuelve a pendiente y conserva el consentimiento', async () => {
      const c = await trabajador('trab12'); await enviar(c, tres); await rechazar('trab12', 'No se lee el reverso.')
      const antes = (await pedir('GET', CONS, { cookie: c })).cuerpo; expect(antes.envio).toMatchObject({ estado: 'RECHAZADA', motivoRechazo: 'No se lee el reverso.' })
      expect((await enviar(c, { anverso: azul, reverso: rojo })).status).toBe(400); expect((await fila('trab12'))[0].estado).toBe('RECHAZADA')
      const r = await enviar(c, { anverso: azul, reverso: rojo, selfie: verde }); expect(r.status).toBe(201)
      expect(r.cuerpo.envio).toMatchObject({ estado: 'PENDIENTE', motivoRechazo: null }); expect(r.cuerpo.aceptadoEn).toBe(antes.aceptadoEn)
      expect(new Date(r.cuerpo.envio.enviadoEn) > new Date(antes.envio.enviadoEn)).toBe(true)
      const f = await fila('trab12'); expect(f).toHaveLength(1); cerca(await color(f[0].anverso), [0, 0, 254]); cerca(await color(f[0].selfie), [0, 255, 1])
    })
  })
  describe('CP-514 · Pendiente o aprobada no admite reemplazo', () => {
    it.each(['PENDIENTE', 'APROBADA'])('%s: 409 y conserva las fotos', async (estado) => {
      const u = estado === 'PENDIENTE' ? 'trab13' : 'trab14'; const c = await trabajador(u); await enviar(c, tres); await sql(`update envios_identidad set estado=$2::"EstadoIdentidad" where usuario_id=(select id from usuarios where usuario=$1)`, [u, estado])
      const a = (await fila(u))[0].anverso; expect((await enviar(c, { anverso: azul, reverso: azul, selfie: azul })).status).toBe(409); const f = (await fila(u))[0]; expect(f.estado).toBe(estado); expect(f.anverso.equals(a)).toBe(true)
    })
  })
  describe('CP-515 · Sesión y roles', () => {
    const rutas = [['GET', CONS], ['PUT', CONS], ['POST', '/perfil/identidad']]
    it.each(rutas)('%s %s sin sesión: 401', async (m, r) => { expect((await pedir(m, r)).status).toBe(401) })
    it.each([['admin.a', 'qa-hu60-a'], ['sup.a', 'qa-hu60-a'], ['super.qa', null]])('%s: 403 en los 3 accesos', async (u, s) => {
      const cookie = await login(u, s); for (const [m, r] of rutas) expect((await pedir(m, r, { cookie })).status).toBe(403)
    })
    it('trabajador desactivado con la sesión abierta: no puede enviar', async () => {
      const c = await trabajador('trab15'); await sql(`update usuarios set activo=false where usuario='trab15'`)
      try { expect([401, 403]).toContain((await enviar(c, tres)).status) } finally { await sql(`update usuarios set activo=true where usuario='trab15'`) } expect(await fila('trab15')).toHaveLength(0)
    })
  })
  describe('CP-516 · Aislamiento entre empresas y personas', () => {
    let c
    const A = '60600000-0000-4000-8000-000000000001', B = '60600000-0000-4000-8000-000000000002'
    beforeAll(async () => { await enviar(await trabajador('trab16'), tres); await enviar(await trabajador('berta.b', 'qa-hu60-b'), tres); c = new Client({ connectionString: sec.run }); await c.connect() })
    afterAll(() => c.end())
    const ctx = (e) => c.query(`select set_config('app.empresa_id',$1,false)`, [e])
    it('el rol de la API no puede saltarse RLS', async () => { expect((await c.query('select rolsuper,rolbypassrls from pg_roles where rolname=current_user')).rows[0]).toEqual({ rolsuper: false, rolbypassrls: false }) })
    it.each(['envios_identidad', 'consentimientos_biometricos'])('%s: sin contexto 0 filas; cada empresa solo ve las suyas', async (t) => {
      await ctx(''); expect((await c.query(`select 1 from ${t}`)).rowCount).toBe(0)
      for (const e of [A, B]) { await ctx(e); const r = await c.query(`select distinct empresa_id from ${t}`); expect(r.rows).toEqual([{ empresa_id: e }]) }
    })
    it('B no puede modificar, borrar ni insertar datos de A', async () => {
      await ctx(B); expect((await c.query(`update envios_identidad set estado='APROBADA' where empresa_id=$1`, [A])).rowCount).toBe(0); expect((await c.query('delete from envios_identidad where empresa_id=$1', [A])).rowCount).toBe(0)
      await expect(c.query(`insert into consentimientos_biometricos(empresa_id,usuario_id,version,texto) values($1,'60600000-0000-4000-8000-000000000105','x','x')`, [A])).rejects.toThrow(/row-level security/)
    })
    it('B no puede registrar consentimiento para un trabajador de A', async () => { await ctx(B); await expect(c.query(`insert into consentimientos_biometricos(empresa_id,usuario_id,version,texto) values($1,'60600000-0000-4000-8000-000000000105','x','x')`, [B])).rejects.toThrow(/row-level security/) })
    it('un trabajador no ve el envío de otro de su empresa', async () => { const r = await pedir('GET', CONS, { cookie: await login('trab17') }); expect(r.cuerpo).toMatchObject({ aceptadoEn: null, envio: null }) })
  })
  describe('CP-517 · Reglas de la base', () => {
    it.each([null, '', '   '])('rechazada con motivo %j: la base lo impide', async (m) => { await expect(rechazar('trab16', m)).rejects.toThrow(/motivo_estado/) })
    it('un pendiente no puede llevar motivo', async () => { await expect(sql(`update envios_identidad set motivo_rechazo='x' where estado='PENDIENTE'`)).rejects.toThrow(/motivo_estado/) })
    it('no hay envío sin consentimiento', async () => { await expect(sql(`insert into envios_identidad(empresa_id,usuario_id,version,anverso,reverso,selfie) values('60600000-0000-4000-8000-000000000001','60600000-0000-4000-8000-000000000122','x','a','a','a')`)).rejects.toThrow(/foreign key/) })
  })
})

// Ronda 2 (dev bc4ba38)
describe('HU-60 · Ronda 2', () => {
  it.each(['anverso', 'reverso', 'selfie'])('CP-505 · DEF-83: %s de 10 MB + 1 byte responde 413 en español con el límite', async (campo) => {
    const r = await enviar(await trabajador('trab3'), { ...tres, [campo]: rellenar(rojo, MB10 + 1) })
    expect(r.status).toBe(413); expect(r.cuerpo).toEqual({ statusCode: 413, message: 'Cada foto debe pesar como máximo 10 MB.', error: 'Archivo demasiado grande' })
  })
  it('CP-508 · DEF-80: tres fotos de 200 MP en un envío se guardan reducidas a 4096 px como máximo', async () => {
    const g = await foto('#0000ff', { w: 16320, h: 12240 }); const r = await enviar(await trabajador('trab9'), { anverso: g, reverso: g, selfie: g })
    expect(r.status).toBe(201); const [f] = await fila('trab9')
    for (const c of ['anverso', 'reverso', 'selfie']) { const m = await sharp(f[c]).metadata(); expect([m.format, m.width, m.height]).toEqual(['jpeg', 4096, 3072]) }
  })
})
