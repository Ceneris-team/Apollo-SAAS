# QA HU-18 (APO-88) ronda 3 · genera documentos de prueba (PDF, PPTX, PPT) de cualquier tamaño
# sin cargarlos en memoria. Uso: py -I generar_fixtures_hu18_r3.py <carpeta>
import os, struct, sys, zipfile

OUT = sys.argv[1]
CHUNK = os.urandom(8 * 1024 * 1024)


def relleno(f, n):
    while n > 0:
        k = min(n, len(CHUNK))
        f.write(CHUNK[:k])
        n -= k


def pdf(nombre, total, romper=None):
    """PDF válido de 1 página con xref clásica; el flujo de contenido rellena hasta `total` bytes."""
    ruta = os.path.join(OUT, nombre)
    cab = b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"
    objs = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >>\nendobj\n",
    ]
    fijo = len(cab) + sum(map(len, objs))
    # cola aproximada para calcular el relleno exacto
    def cola(n, x):
        xref = b"xref\n0 5\n0000000000 65535 f \n" + b"".join(b"%010d 00000 n \n" % o for o in x)
        return b"\nendstream\nendobj\n" + xref + b"trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % n
    o4 = fijo
    stream_hdr = lambda n: b"4 0 obj\n<< /Length %d >>\nstream\n" % n
    offs = []
    p = len(cab)
    for ob in objs:
        offs.append(p)
        p += len(ob)
    offs.append(o4)
    # iterar para cuadrar tamaño
    n = max(0, total - fijo - 200)
    for _ in range(5):
        xref_pos = o4 + len(stream_hdr(n)) + n + len(b"\nendstream\nendobj\n")
        largo = o4 + len(stream_hdr(n)) + n + len(cola(xref_pos, offs))
        n += total - largo
    xref_pos = o4 + len(stream_hdr(n)) + n + len(b"\nendstream\nendobj\n")
    c = cola(xref_pos, offs)
    if romper == "startxref":
        c = c.replace(b"startxref\n%d" % xref_pos, b"startxref\n7")
    with open(ruta, "wb") as f:
        f.write(cab)
        for ob in objs:
            f.write(ob)
        f.write(stream_hdr(n))
        relleno(f, n)
        f.write(c)
    if romper == "truncado":
        with open(ruta, "r+b") as f:
            f.truncate(os.path.getsize(ruta) - 60)
    return ruta, os.path.getsize(ruta)


CT = (b'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      b'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      b'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      b'<Default Extension="xml" ContentType="application/xml"/><Default Extension="mp4" ContentType="video/mp4"/>'
      b'<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>'
      b'%s</Types>')
NS = b'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"'


def pptx(nombre, media_bytes, diapositivas=2, slides=None, bomba=False, zip64=True):
    ruta = os.path.join(OUT, nombre)
    slides = diapositivas if slides is None else slides
    ov = b"".join(b'<Override PartName="/ppt/slides/slide%d.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>' % i for i in range(1, slides + 1))
    pres = (b'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation ' + NS + b'><p:sldIdLst>'
            + b"".join(b'<p:sldId id="%d" r:id="rId%d"/>' % (255 + i, i) for i in range(1, diapositivas + 1))
            + b'</p:sldIdLst><p:sldSz cx="9144000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>')
    rels = (b'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            + b"".join(b'<Relationship Id="rId%d" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide%d.xml"/>' % (i, i) for i in range(1, diapositivas + 1))
            + b'</Relationships>')
    root_rels = (b'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                 b'<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>')
    slide = lambda i: (b'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld ' + NS + b'><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>'
                       b'<p:sp><p:nvSpPr><p:cNvPr id="2" name="Titulo"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:p><a:r><a:t>Diapositiva %d QA HU-18</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>' % i)
    with zipfile.ZipFile(ruta, "w", zipfile.ZIP_DEFLATED, allowZip64=True) as z:
        z.writestr("[Content_Types].xml", CT % ov)
        z.writestr("_rels/.rels", root_rels)
        z.writestr("ppt/presentation.xml", pres)
        z.writestr("ppt/_rels/presentation.xml.rels", rels)
        for i in range(1, slides + 1):
            z.writestr("ppt/slides/slide%d.xml" % i, slide(i))
        if bomba:
            zi = zipfile.ZipInfo("ppt/media/relleno.bin")
            zi.compress_type = zipfile.ZIP_DEFLATED
            with z.open(zi, "w", force_zip64=True) as w:
                ceros = bytes(8 * 1024 * 1024)
                for _ in range(media_bytes // len(ceros)):
                    w.write(ceros)
        elif media_bytes:
            zi = zipfile.ZipInfo("ppt/media/video1.mp4")
            zi.compress_type = zipfile.ZIP_STORED
            with z.open(zi, "w", force_zip64=zip64) as w:
                relleno(w, media_bytes)
    return ruta, os.path.getsize(ruta)


FREE, END, FATSECT, DIFSECT, NOSTREAM = 0xFFFFFFFF, 0xFFFFFFFE, 0xFFFFFFFD, 0xFFFFFFFC, 0xFFFFFFFF


def ppt(nombre, doc_bytes, cifrado=False, truncar=0):
    """CFB v4 (sectores de 4096) con «Current User» y «PowerPoint Document» (registro tipo 1000)."""
    ruta = os.path.join(OUT, nombre)
    ss = 4096
    cu = bytearray(ss)
    struct.pack_into("<I", cu, 0, 0)
    struct.pack_into("<I", cu, 12, 0xF3D1C4DF if cifrado else 0xE391C05F)
    n_doc = -(-doc_bytes // ss)
    n_fat = n_difat = 0
    while True:
        t = 1 + 1 + n_doc + n_fat + n_difat
        nf = -(-t // 1024)
        nd = -(-max(0, nf - 109) // 1023)
        if (nf, nd) == (n_fat, n_difat):
            break
        n_fat, n_difat = nf, nd
    s_dir, s_cu, s_doc = 0, 1, 2
    s_fat = 2 + n_doc
    s_difat = s_fat + n_fat
    total = s_difat + n_difat
    fat_sectores = list(range(s_fat, s_fat + n_fat))
    # cabecera
    h = bytearray(512)
    h[0:8] = bytes.fromhex("d0cf11e0a1b11ae1")
    struct.pack_into("<HHHHH", h, 24, 0x3E, 4, 0xFFFE, 12, 6)
    struct.pack_into("<IIIIIIIII", h, 40, 1, n_fat, s_dir, 0, 4096, END, 0, s_difat if n_difat else END, n_difat)
    for i in range(109):
        struct.pack_into("<I", h, 76 + 4 * i, fat_sectores[i] if i < n_fat else FREE)
    # directorio
    def entrada(nombre, tipo, inicio, tam, hijo=NOSTREAM, der=NOSTREAM):
        e = bytearray(128)
        n = (nombre + "\0").encode("utf-16-le") if nombre else b""
        e[0:len(n)] = n
        struct.pack_into("<HBB", e, 64, len(n), tipo, 1)
        struct.pack_into("<III", e, 68, NOSTREAM, der, hijo)
        struct.pack_into("<IQ", e, 116, inicio, tam)
        return e
    d = (entrada("Root Entry", 5, END, 0, hijo=1) + entrada("Current User", 2, s_cu, ss, der=2)
         + entrada("PowerPoint Document", 2, s_doc, doc_bytes))
    d += bytearray(ss - len(d))
    for k in range(3, 32):
        struct.pack_into("<III", d, k * 128 + 68, NOSTREAM, NOSTREAM, NOSTREAM)
    # FAT
    fat = [FREE] * (n_fat * 1024)
    fat[s_dir] = END
    fat[s_cu] = END
    for i in range(n_doc):
        fat[s_doc + i] = s_doc + i + 1 if i < n_doc - 1 else END
    for s in fat_sectores:
        fat[s] = FATSECT
    for i in range(n_difat):
        fat[s_difat + i] = DIFSECT
    with open(ruta, "wb") as f:
        f.write(h + bytes(ss - 512))
        f.write(d)
        f.write(cu)
        rec = struct.pack("<HHI", 0x000F, 1000, doc_bytes - 8)
        f.write(rec)
        relleno(f, doc_bytes - 8)
        f.write(bytes(n_doc * ss - doc_bytes))
        f.write(struct.pack("<%dI" % len(fat), *fat))
        resto = fat_sectores[109:]
        for i in range(n_difat):
            bloque = resto[i * 1023:(i + 1) * 1023]
            bloque += [FREE] * (1023 - len(bloque))
            bloque.append(s_difat + i + 1 if i < n_difat - 1 else END)
            f.write(struct.pack("<1024I", *bloque))
    assert os.path.getsize(ruta) == (total + 1) * ss
    if truncar:
        with open(ruta, "r+b") as f:
            f.truncate(truncar)
    return ruta, os.path.getsize(ruta)


if __name__ == "__main__":
    MiB = 1024 * 1024
    LIM = 200 * MiB
    plan = sys.argv[2].split(",") if len(sys.argv) > 2 else ["todo"]
    hechos = []
    def quiere(k):
        return "todo" in plan or k in plan
    if quiere("chicos"):
        hechos += [pdf("clase.pdf", 5_000_000), pptx("clase.pptx", 0), ppt("clase.ppt", 300_000)]
    if quiere("bordes"):
        hechos += [pdf("borde-200mib-menos1.pdf", LIM - 1), pdf("borde-200mib.pdf", LIM), pdf("borde-200mib-mas1.pdf", LIM + 1),
                   pptx("borde-pptx-mas200.pptx", LIM + 10 * MiB), ppt("borde-ppt-mas200.ppt", LIM + 10 * MiB)]
    if quiere("negativos"):
        hechos += [pdf("pdf-startxref-roto-300mb.pdf", 300_000_000, romper="startxref"),
                   pdf("pdf-truncado-300mb.pdf", 300_000_000, romper="truncado"),
                   pptx("pptx-falta-diapositiva-300mb.pptx", 300_000_000, diapositivas=3, slides=2),
                   pptx("pptx-bomba-zip.pptx", 3 * 1024 * MiB, bomba=True),
                   ppt("ppt-cifrado-300mb.ppt", 300_000_000, cifrado=True),
                   ppt("ppt-truncado-300mb.ppt", 300_000_000, truncar=150_000_000)]
    if quiere("video-pptx"):
        hechos += [pptx("pptx-video-300mb.pptx", 300_000_000)]
    if quiere("grandes"):
        hechos += [pdf("manual-2gb.pdf", 2_200_000_414), pptx("presentacion-2gb.pptx", 2_200_000_000),
                   ppt("presentacion-2gb.ppt", 2_200_000_000)]
    if quiere("zip64"):
        hechos += [pptx("presentacion-4_5gb-zip64.pptx", 4_500_000_000)]
    for r, t in hechos:
        print(f"{os.path.basename(r)}\t{t}")
