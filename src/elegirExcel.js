import{normal}from'./cargaExcel';
// Encuentra el Excel correcto dentro de una carpeta mirando sus hojas, no su nombre.
// De los que sirven toma el guardado más recientemente; las copias o respaldos quedan para el final.
let XLSX;
const AE=['Detalle Diario','Resumen Mensual','Tiempo muerto horario'];
const HOJAS={manual:['Carga Datos'],autoelevador:AE,autoelevador_noche:AE,logueo:['Control_Diario'],cap_matriz:['Hechos_Capacitacion']};
const COPIA=/\b(COPIA|COPY|BACKUP|RESPALDO|ANTERIOR|VIEJO|VIEJA|OLD)\b/;
const vistos=new Map(); // para no volver a abrir cada 5 minutos los que no cambiaron

export function anioDeNombre(nombre){const m=String(nombre).match(/(?:^|\D)(20\d{2})(?:\D|$)/);return m?+m[1]:null}

// Hojas del Excel y, si es de Autoelevador, si es el del turno noche.
async function mirar({ruta,file}){
 const k=`${ruta}|${file.lastModified}|${file.size}`;if(vistos.has(k))return vistos.get(k);
 XLSX??=await import('xlsx');
 const datos=await file.arrayBuffer(),hojas=XLSX.read(datos,{type:'array',bookSheets:true}).SheetNames,set=new Set(hojas.map(normal));
 let noche=null;
 if(AE.every(x=>set.has(normal(x)))){
  // Igual que la lectura: el de Mañana-Tarde tiene columna Turno; el de Noche no (o dice Noche).
  const hoja=hojas.find(x=>normal(x)===normal(AE[0])),wb=XLSX.read(datos,{type:'array',sheets:[hoja],sheetRows:20});
  const m=XLSX.utils.sheet_to_json(wb.Sheets[hoja],{header:1,defval:null,raw:true}),i=(m[0]||[]).map(normal).indexOf('TURNO');
  const turnos=i<0?[]:m.slice(1).map(r=>normal(r[i])).filter(Boolean);
  noche=i<0||(turnos.length>0&&turnos.every(t=>t.includes('NOCHE')));
 }
 const r={set,noche};vistos.set(k,r);return r;
}

const nivel=ruta=>ruta.split('/').length;
const detalle=fs=>fs.slice(0,4).map(f=>`“${f.ruta}” (${f.error})`).join(', ')+(fs.length>4?` y ${fs.length-4} más`:'');
const AYUDA='Fijate que abra en Excel y que en OneDrive esté en “Mantener siempre en este dispositivo”. Si abre bien, puede ser que la ruta sea muy larga: acortá el nombre del archivo o de la carpeta.';

export async function elegirExcel(tipo,archivos,carpeta,fallas=[]){
 const esCopia=x=>COPIA.test(normal(x.ruta))?1:0;
 const orden=[...archivos].sort((a,b)=>esCopia(a)-esCopia(b)||b.file.lastModified-a.file.lastModified);
 const malos=[...fallas];
 for(const x of orden){
  let v;try{v=await mirar(x)}catch(e){malos.push({ruta:x.ruta,error:e?.name||'Error'});continue}
  if(!HOJAS[tipo].every(n=>v.set.has(normal(n))))continue;
  if(tipo==='autoelevador'&&v.noche)continue;
  if(tipo==='autoelevador_noche'&&!v.noche)continue;
  // Lo ilegible en subcarpetas (históricos) no molesta; al mismo nivel podría ser la versión nueva: no publica la vieja.
  const dudosos=malos.filter(f=>nivel(f.ruta)<=nivel(x.ruta));
  if(dudosos.length)throw new Error(`Encontré “${x.ruta}”, pero no pude leer ${detalle(dudosos)} y podría ser más nuevo, así que no publiqué. ${AYUDA}`);
  return x;
 }
 throw new Error(`En “${carpeta}” no encontré el Excel${tipo==='autoelevador'?' de Mañana-Tarde':tipo==='autoelevador_noche'?' de Noche':''} (tiene que tener ${HOJAS[tipo].length>1?'las hojas':'la hoja'} ${HOJAS[tipo].join(', ')}).${malos.length?` No pude leer ${detalle(malos)}. ${AYUDA}`:''}`);
}
