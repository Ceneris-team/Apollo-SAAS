// Adapta las pruebas ya aprobadas de HU-03 (ronda 3) a la copia hu04_reg2 y a la API 3204. No cambia lo que comprueban.
const fs=require('fs'),{execFileSync}=require('child_process'),b=require('../base/hu04_reg2.json')
const psql=(a,i)=>execFileSync('docker',['exec','-i','apollo-qa-db','psql','-U',new URL(b.admin).username,'-d',b.db,'-v','ON_ERROR_STOP=1',...a],{input:i,encoding:'utf8'})
psql(['-v',"su='super.qa'",'-q'],fs.readFileSync(__dirname+'/hu03/fixture.sql'))
let t=fs.readFileSync(__dirname+'/hu03/ca-api.mjs','utf8').replace(/'apo12-r3-db', 'psql', '-U', 'apollo', '-d', 'apollo'/,`'apollo-qa-db','psql','-U','${new URL(b.admin).username}','-d','${b.db}'`).replaceAll("'qa.superadmin'","'super.qa'").replace(/^const PASS = .*$/m,'const PASS = process.env.QA_CLAVE;')
fs.writeFileSync(__dirname+'/hu03/reg-api.mjs',t)
