// QA APO-515: corre las pruebas del dev quitando en memoria la línea del arreglo (no toca el código del repo). Deben fallar.
import base from '../../../../apps/client/vite.config.ts'
export default {...base,root:process.cwd(),plugins:[{name:'qa-sin-arreglo',enforce:'pre',transform(c,id){if(!id.replace(/\\/g,'/').endsWith('hooks/useVigilanteSesion.ts'))return;const s=c.replace('if (respuesta.status === 401) return','');if(s===c)throw Error('no se encontró la línea del arreglo');return s}},...(base.plugins??[])]}
