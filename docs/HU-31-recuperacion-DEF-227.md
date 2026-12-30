# HU-31 · Recuperar referencias de imágenes anteriores

Las primeras versiones de la migración `20261224103000_hu31_unique_imagen_banco_sha256` eliminaron filas duplicadas del banco. Una revisión que todavía apunta al ID eliminado conserva ese ID, pero perdió el vínculo con la huella de la foto. Para recuperar el vínculo se necesita un respaldo del mismo entorno tomado antes de la migración.

1. Con el responsable de la base, verifica el historial de migraciones de cada entorno mediante [el procedimiento de checksums](migraciones-checksum.md). Registra el entorno, la migración aplicada y su checksum en APO-147. QA identificó la versión original mediante el prefijo `e36c4dd5`. Comprueba también las variantes de finales de línea. Si se detecta una versión afectada, restaura el respaldo previo en una base separada.
2. Con `psql` conectado a esa restauración, exporta los identificadores y las huellas. El archivo contiene metadatos internos y debe conservarse localmente.

   ```sql
   \copy (SELECT empresa_id, id, sha256 FROM imagenes_banco) TO 'hu31-imagenes-respaldo.csv' WITH (FORMAT csv, HEADER true)
   ```

3. Desde el directorio que contiene el CSV, prueba primero contra una copia reciente de la base afectada. Usa una cuenta de mantenimiento con visibilidad de todas las empresas. PostgreSQL detiene el script si RLS ocultaría filas. El script revierte por defecto y muestra cuántas referencias quedarían sin imagen. Relaciona el ID borrado con una imagen vigente de la misma empresa y con la misma huella. Conserva la consulta de la URL y deja los casos sin coincidencia para revisión.

   ```sh
   psql -f apps/api/scripts/reparar-referencias-hu31.sql
   ```

4. Tras validar la copia y sacar un respaldo de la base actual, ejecuta contra la base autorizada en una ventana de mantenimiento. El script toma bloqueos de escritura en las tablas afectadas.

   ```sh
   psql -v aplicar=true -f apps/api/scripts/reparar-referencias-hu31.sql
   ```

Si faltan respaldos o quedan referencias sin coincidencia, revisa cada juego con su responsable para reasignar la foto. El historial de Prisma identifica qué SQL se ejecutó y el respaldo proporciona las asociaciones perdidas.
