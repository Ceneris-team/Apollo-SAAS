-- CP-325 · datos en el estado previo a HU-15 (puestos sin área). Aplicar ANTES de la migración hu15.
INSERT INTO empresas (id, razon_social, ruc, subdominio, actualizado_en) VALUES ('73730000-0000-4000-8000-000000000001','QA Migracion SAC','20737300009','qa-mig',now());
INSERT INTO areas (id, empresa_id, nombre) VALUES
 ('73730000-0000-4000-8000-000000000011','73730000-0000-4000-8000-000000000001','Operaciones'),
 ('73730000-0000-4000-8000-000000000012','73730000-0000-4000-8000-000000000001','Mantenimiento');
INSERT INTO puestos (id, empresa_id, nombre) SELECT ('73730000-0000-4000-8000-0000000000'||n)::uuid,'73730000-0000-4000-8000-000000000001',nombre
 FROM (VALUES ('21','Mayoria 3 a 1'),('22','Empate 1 a 1'),('23','Sin trabajadores'),('24','Un solo trabajador')) v(n,nombre);
INSERT INTO usuarios (id, empresa_id, nombres, apellidos, password_hash, rol, usuario, area_id, puesto_id)
SELECT gen_random_uuid(),'73730000-0000-4000-8000-000000000001','T'||v.i,'Mig','x','TRABAJADOR','mig.t'||v.i,('73730000-0000-4000-8000-0000000000'||v.a)::uuid,('73730000-0000-4000-8000-0000000000'||v.p)::uuid
FROM (VALUES (1,'11','21'),(2,'11','21'),(3,'11','21'),(4,'12','21'),(5,'11','22'),(6,'12','22'),(7,'12','24')) v(i,a,p);
