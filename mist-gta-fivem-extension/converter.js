'use strict';

const $ = s => document.querySelector(s);
const STREAM = new Set(['yft','ytd','ydr','ydd','ybn','ymap','ytyp','ycd','ymt','ynv','ypt','yld']);
const META = [
  ['<CHandlingDataMgr','HANDLING_FILE','handling'],
  ['<CVehicleModelInfo__InitDataList','VEHICLE_METADATA_FILE','vehicles'],
  ['<CVehicleModelInfoVarGlobal','CARCOLS_FILE','carcols'],
  ['<CVehicleModelInfoVariation','VEHICLE_VARIATION_FILE','carvariations'],
  ['<CVehicleMetadataMgr','VEHICLE_LAYOUTS_FILE','vehiclelayouts']
];
const dec = new TextDecoder();
let files = [], events = 0, lang = 'pt', busy = false;
const TXT = {
 pt:{intro:'Converte veículos addon, mapas/MLO e ficheiros META em resources FiveM prontos a instalar.',input:'Importar ficheiros',drop:'Arrasta os ficheiros para aqui',hint:'ZIP, dlc.rpf ou ficheiros soltos (YFT, YTD, YMAP, YTYP, META, GXT2…)',browse:'ESCOLHER FICHEIROS',name:'Nome do resource',console:'Console de análise',empty:'À espera de ficheiros. Importa um ZIP ou RPF para começar.',download:'↓  GERAR RESOURCE ZIP',clear:'LIMPAR',reading:'A ler ',invalid:'RPF7 inválido',encrypted:'Ignorado (encriptado): ',failed:'Falhou ',rpfFiles:' ficheiros',building:'A gerar ZIP…',generated:'Gerado ',type:'Tipo: ',vehicles:'veículos addon',maps:'mapa/MLO/props',none:'nada reconhecido',model:'Modelo: ',meta:'Meta: ',missing:'Falta ',guess:'Nome de ',guessGxt:' assumido a partir do GXT: ',error:'Erro: ',source:'Página GTA5-Mods associada: ',sourceNote:'A página foi detetada. Por segurança, descarrega o ficheiro no site e importa-o aqui; o Chrome não permite à extensão ler silenciosamente ficheiros descarregados de outros domínios.',skip:'ignorado(s)',dup:'duplicado(s)',success:'Resource criado com sucesso.'},
 en:{intro:'Convert addon vehicles, maps/MLOs and META files into ready-to-install FiveM resources.',input:'Import files',drop:'Drop files here',hint:'ZIP, dlc.rpf or loose files (YFT, YTD, YMAP, YTYP, META, GXT2…)',browse:'CHOOSE FILES',name:'Resource name',console:'Analysis console',empty:'Waiting for files. Import a ZIP or RPF to start.',download:'↓  BUILD RESOURCE ZIP',clear:'CLEAR',reading:'Reading ',invalid:'Invalid RPF7',encrypted:'Skipped (encrypted): ',failed:'Failed ',rpfFiles:' files',building:'Building ZIP…',generated:'Generated ',type:'Type: ',vehicles:'addon vehicles',maps:'map/MLO/props',none:'nothing recognized',model:'Model: ',meta:'Meta: ',missing:'Missing ',guess:'Name of ',guessGxt:' guessed from GXT: ',error:'Error: ',source:'Associated GTA5-Mods page: ',sourceNote:'The page was detected. For safety, download the file on the site and import it here; Chrome does not let the extension silently read downloads from other domains.',skip:'skipped',dup:'duplicates',success:'Resource created successfully.'}
};
const t = k => TXT[lang][k] || TXT.pt[k] || k;
function log(message, cls=''){const d=document.createElement('div');d.textContent=message; if(cls)d.className=cls; $('#log').appendChild(d);$('#log').scrollTop=1e6;events++;$('#logCount').textContent=events+' EVENTS';}
function clearLog(){ $('#log').innerHTML='';events=0;$('#logCount').textContent='0 EVENTS'; }
function ext(n){return ((n.match(/\.([^.\/]+)$/)||[])[1]||'').toLowerCase();}
function base(p){return p.split('/').pop();}
function safeName(s){return (s||'mist_resource').toLowerCase().replace(/[^a-z0-9_-]+/g,'_').replace(/^_+|_+$/g,'').slice(0,48)||'mist_resource';}
function u32(dv,o){if(o<0||o+4>dv.byteLength)throw new Error('Unexpected end of file');return dv.getUint32(o,true);}
async function inflateRaw(bytes){const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));return new Uint8Array(await new Response(stream).arrayBuffer());}

// ZIP reader: parses the central directory and supports stored/DEFLATE entries.
async function readZip(bytes){
 const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let eocd=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65558);i--){if(u32(dv,i)===0x06054b50){eocd=i;break;}}
 if(eocd<0)throw new Error('ZIP directory not found');
 const total=dv.getUint16(eocd+10,true), cdOffset=u32(dv,eocd+16);let p=cdOffset;const out=[];
 for(let i=0;i<total;i++){
  if(u32(dv,p)!==0x02014b50)throw new Error('Invalid ZIP directory');
  const method=dv.getUint16(p+10,true), csize=u32(dv,p+20), nlen=dv.getUint16(p+28,true), elen=dv.getUint16(p+30,true), clen=dv.getUint16(p+32,true), lhoff=u32(dv,p+42);
  const name=dec.decode(bytes.subarray(p+46,p+46+nlen));p+=46+nlen+elen+clen;
  if(name.endsWith('/'))continue;
  if(csize===0xffffffff||lhoff===0xffffffff)throw new Error('ZIP64 não suportado');
  if(u32(dv,lhoff)!==0x04034b50)throw new Error('Invalid ZIP local header');
  const ln=dv.getUint16(lhoff+26,true), le=dv.getUint16(lhoff+28,true), start=lhoff+30+ln+le;
  const compressed=bytes.subarray(start,start+csize);let data;
  if(method===0)data=compressed.slice();else if(method===8)data=await inflateRaw(compressed);else {log(`ZIP: método ${method} não suportado em ${name}`,'wa');continue;}
  out.push({path:name,data});
 }
 return out;
}

async function readRpf(bytes){
 const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(bytes.length<16||u32(dv,0)!==0x52504637)throw new Error(t('invalid'));
 const count=u32(dv,4),enc=u32(dv,12),tableEnd=16+count*16;
 if(tableEnd>bytes.length)throw new Error('RPF entry table truncated');
 if(enc!==0&&enc!==0x4E45504F)throw new Error('RPF '+t('encrypted'));
 const nameAt=o=>{let s=tableEnd+o,e=s;while(e<bytes.length&&bytes[e])e++;return dec.decode(bytes.subarray(s,e));};
 const out=[];
 const walk=async(i,path,depth)=>{
  if(depth>32||i>=count)return;
  const o=16+i*16,y=u32(dv,o),x=u32(dv,o+4);
  if(x===0x7FFFFF00){const idx=u32(dv,o+8),cnt=u32(dv,o+12),nm=i===0?'':nameAt(y),p=nm?(path?path+'/'+nm:nm):path;for(let j=idx;j<idx+cnt&&j<count;j++)await walk(j,p,depth+1);return;}
  const nm=nameAt(y&0xffff),size=((y>>>16)&0xffff)|((x&0xff)<<16),off=((x>>>8)&0x7fffff)*512,res=(x&0x80000000)!==0,full=path?path+'/'+nm:nm;
  if(off+size>bytes.length){log(t('failed')+full+': invalid data range','er');return;}
  try{
   if(res){const sys=u32(dv,o+8),gfx=u32(dv,o+12);let data=bytes.slice(off,off+size);if(!(data[0]===0x52&&data[1]===0x53&&data[2]===0x43&&data[3]===0x37)){const h=new DataView(new ArrayBuffer(16));h.setUint32(0,0x37435352,true);h.setUint32(4,((sys>>>28)&15)|(((gfx>>>28)&15)<<4),true);h.setUint32(8,sys,true);h.setUint32(12,gfx,true);const wrapped=new Uint8Array(16+data.length);wrapped.set(new Uint8Array(h.buffer));wrapped.set(data,16);data=wrapped;}out.push({path:full,data});}
   else{const un=u32(dv,o+8),et=u32(dv,o+12);if(et!==0){log(t('encrypted')+full,'wa');return;}const data=size===0?bytes.slice(off,off+un):await inflateRaw(bytes.subarray(off,off+size));out.push({path:full,data});}
  }catch(err){log(t('failed')+full+': '+err.message,'er');}
 };
 await walk(0,'',0);return out;
}
async function ingest(path,data){const e=ext(path);if(e==='rpf'){try{const entries=await readRpf(data);log('RPF '+base(path)+': '+entries.length+t('rpfFiles'),'ok');for(const f of entries)await ingest(path+'/'+f.path,f.data);}catch(err){log('RPF '+base(path)+': '+err.message,'er');}}else if(e==='zip'){try{const entries=await readZip(data);for(const f of entries)await ingest(f.path,f.data);}catch(err){log('ZIP '+base(path)+': '+err.message,'er');}}else files.push({path,data});}
function joaat(value){let h=0;for(const b of new TextEncoder().encode(value.toLowerCase())){h=(h+b)>>>0;h=(h+(h<<10))>>>0;h^=h>>>6;}h=(h+(h<<3))>>>0;h^=h>>>11;h=(h+(h<<15))>>>0;return h>>>0;}
function readGxt(bytes){const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),m=new Map();if(bytes.length<8||u32(dv,0)!==0x47585432)return m;const n=u32(dv,4);for(let i=0;i<n;i++){const h=u32(dv,8+i*8),o=u32(dv,12+i*8);if(o>=bytes.length)continue;let e=o;while(e<bytes.length&&bytes[e])e++;m.set(h,dec.decode(bytes.subarray(o,e)));}return m;}
function escapeLua(s){return String(s).replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/\r?\n/g,' ');}
function plan(){
 const gx={};const P={stream:new Map(),meta:[],models:[],ytyp:[],skip:0,dup:0,warn:[],count:{}};
 for(const item of files){const n=base(item.path),e=ext(n),k=n.toLowerCase();if(STREAM.has(e)){if(P.stream.has(k)){P.dup++;continue;}P.stream.set(k,{name:n,data:item.data});P.count[e]=(P.count[e]||0)+1;if(e==='ytyp')P.ytyp.push(n);}else if(e==='meta'||e==='xml'){const txt=dec.decode(item.data);const m=META.find(x=>txt.includes(x[0]));if(m)P.meta.push({key:m[1],type:m[2],text:txt});else P.skip++;}else if(e==='gxt2'){const l=(item.path.match(/\/([a-z]+)dlc\.rpf\//i)||[])[1]||'x';gx[l.toLowerCase()]=readGxt(item.data);}else P.skip++;}
 const gt=gx.american||Object.values(gx)[0]||new Map(),seen={};for(const m of P.meta){seen[m.type]=(seen[m.type]||0)+1;m.file=m.type+(seen[m.type]>1?'_'+seen[m.type]:'')+'.meta';}
 for(const m of P.meta.filter(x=>x.type==='vehicles')){try{const doc=new DOMParser().parseFromString(m.text,'text/xml');if(doc.querySelector('parsererror')){P.warn.push('XML inválido em '+m.file);continue;}doc.querySelectorAll('Item').forEach(item=>{const a=item.querySelector(':scope > modelName');if(!a)return;const g=item.querySelector(':scope > gameName'),mk=item.querySelector(':scope > vehicleMakeName'),game=(g?g.textContent:a.textContent).trim(),make=mk?mk.textContent.trim():'';P.models.push({model:a.textContent.trim(),game,make,name:gt.get(joaat(game)),makeName:make?gt.get(joaat(make)):undefined});});}catch(e){P.warn.push('Falha ao analisar '+m.file+': '+e.message);}}
 const used=new Set(P.models.flatMap(m=>[joaat(m.game),m.make?joaat(m.make):0])),left=[...gt].filter(([h])=>!used.has(h)),miss=P.models.filter(m=>!m.name);if(miss.length===1&&left.length===1){miss[0].name=left[0][1];miss[0].guess=true;P.warn.push(t('guess')+miss[0].model+t('guessGxt')+left[0][1]);}
 for(const m of P.models)for(const x of ['.yft','.ytd'])if(!P.stream.has((m.model+x).toLowerCase()))P.warn.push(t('missing')+m.model+x);
 P.map=P.ytyp.length>0||(P.count.ymap||0)>0||(P.count.ybn||0)>0;P.veh=P.meta.some(m=>m.type==='vehicles');return P;
}
function render(P){$('#sStream').textContent=P.stream.size;$('#sMeta').textContent=P.meta.length;$('#sVehicles').textContent=P.models.length;$('#sMaps').textContent=(P.count.ytyp||0)+(P.count.ymap||0)+(P.count.ybn||0);$('#sDup').textContent=P.dup;$('#sSkip').textContent=P.skip;$('#download').disabled=!(P.stream.size||P.meta.length);}
async function refresh(){const P=plan();render(P);const types=[P.veh?t('vehicles'):'',P.map?t('maps'):''].filter(Boolean);log(t('type')+(types.join(' + ')||t('none')),P.stream.size?'ok':'wa');for(const m of P.models)log(t('model')+m.model+(m.name?' → '+(m.makeName?m.makeName+' ':'')+m.name:' (—)'));for(const w of P.warn)log(w,'wa');for(const m of P.meta)log(t('meta')+m.type+' → data/'+m.file);log(`${P.dup} ${t('dup')} · ${P.skip} ${t('skip')}`);}
async function handle(selected){if(!selected.length)return;files=[];clearLog();for(const f of selected){log(t('reading')+f.name+'…');try{await ingest(f.webkitRelativePath||f.name,new Uint8Array(await f.arrayBuffer()));}catch(e){log(f.name+': '+e.message,'er');}}if(selected[0])$('#resourceName').value=safeName(selected[0].name.replace(/\.[^.]+$/,''));await refresh();}

// Minimal ZIP writer using STORE entries: no bundled third-party library or network dependency.
const CRC_TABLE=(()=>{const a=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?(0xedb88320^(c>>>1)):(c>>>1);a[n]=c>>>0;}return a;})();
function crc32(data){let c=0xffffffff;for(const b of data)c=CRC_TABLE[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
function put16(v,o,n){v.setUint16(o,n,true);}function put32(v,o,n){v.setUint32(o,n>>>0,true);}
function makeZip(entries){const enc=new TextEncoder(),locals=[],centrals=[];let offset=0;for(const entry of entries){const name=enc.encode(entry.name),data=typeof entry.data==='string'?enc.encode(entry.data):entry.data,crc=crc32(data),lh=new Uint8Array(30+name.length+data.length),lv=new DataView(lh.buffer);put32(lv,0,0x04034b50);put16(lv,4,20);put16(lv,6,0x0800);put16(lv,8,0);put16(lv,10,0);put16(lv,12,0x21);put32(lv,14,crc);put32(lv,18,data.length);put32(lv,22,data.length);put16(lv,26,name.length);put16(lv,28,0);lh.set(name,30);lh.set(data,30+name.length);locals.push(lh);const ch=new Uint8Array(46+name.length),cv=new DataView(ch.buffer);put32(cv,0,0x02014b50);put16(cv,4,20);put16(cv,6,20);put16(cv,8,0x0800);put16(cv,10,0);put16(cv,12,0);put16(cv,14,0x21);put32(cv,16,crc);put32(cv,20,data.length);put32(cv,24,data.length);put16(cv,28,name.length);put16(cv,30,0);put16(cv,32,0);put16(cv,34,0);put16(cv,36,0);put32(cv,38,0);put32(cv,42,offset);ch.set(name,46);centrals.push(ch);offset+=lh.length;}
 const centralSize=centrals.reduce((s,x)=>s+x.length,0),end=new Uint8Array(22),ev=new DataView(end.buffer);put32(ev,0,0x06054b50);put16(ev,4,0);put16(ev,6,0);put16(ev,8,entries.length);put16(ev,10,entries.length);put32(ev,12,centralSize);put32(ev,16,offset);put16(ev,20,0);return new Blob([...locals,...centrals,end],{type:'application/zip'});}
function buildEntries(P,name){const entries=[];const listed=[...P.meta.map(m=>'data/'+m.file),...P.ytyp.map(n=>'stream/'+n)];const L=["fx_version 'cerulean'","game 'gta5'","lua54 'yes'",''];if(P.map)L.push("this_is_a_map 'yes'",'');if(P.models.length)L.push("client_script 'client.lua'",'');if(listed.length)L.push('files {',...listed.map((f,i)=>"    '"+f+"'"+(i<listed.length-1?',':'')),'}');for(const m of P.meta)L.push("data_file '"+m.key+"' 'data/"+m.file+"'");for(const n of P.ytyp)L.push("data_file 'DLC_ITYP_REQUEST' 'stream/"+n+"'");entries.push({name:name+'/fxmanifest.lua',data:L.join('\n')+'\n'});for(const m of P.meta)entries.push({name:name+'/data/'+m.file,data:m.text});for(const s of P.stream.values())entries.push({name:name+'/stream/'+s.name,data:s.data});if(P.models.length){const lines=[];for(const m of P.models){lines.push("    AddTextEntry('"+escapeLua(m.game)+"', '"+escapeLua(m.name||m.model.toUpperCase())+"')");if(m.make&&m.makeName)lines.push("    AddTextEntry('"+escapeLua(m.make)+"', '"+escapeLua(m.makeName)+"')");}entries.push({name:name+'/client.lua',data:['CreateThread(function()',...new Set(lines),'end)'].join('\n')+'\n'});}const notes=['# '+name,'','Gerado por MIST // GTA → FiveM.','','## Conteúdo',...Object.entries(P.count).map(([k,v])=>'- '+v+' × '+k),'- '+P.meta.length+' ficheiros meta','','## Instalação','Copiar a pasta para resources e adicionar `ensure '+name+'` ao server.cfg.','','## Avisos',...(P.warn.length?P.warn.map(w=>'- '+w):['- Nenhum']),''];entries.push({name:name+'/NOTES.md',data:notes.join('\n')});return entries;}

$('#browse').addEventListener('click',()=>$('#pick').click());$('#drop').addEventListener('click',e=>{if(e.target.id!=='browse')$('#pick').click();});$('#drop').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('#pick').click();}});$('#pick').addEventListener('change',()=>{handle([...$('#pick').files]);$('#pick').value='';});for(const ev of ['dragenter','dragover'])$('#drop').addEventListener(ev,e=>{e.preventDefault();$('#drop').classList.add('over');});for(const ev of ['dragleave','drop'])$('#drop').addEventListener(ev,e=>{e.preventDefault();$('#drop').classList.remove('over');});$('#drop').addEventListener('drop',e=>handle([...e.dataTransfer.files]));
$('#clear').addEventListener('click',()=>{files=[];clearLog();$('#log').innerHTML='<div class="muted">'+t('empty')+'</div>';render({stream:new Map(),meta:[],models:[],count:{},dup:0,skip:0});});
$('#download').addEventListener('click',()=>{if(busy)return;const name=safeName($('#resourceName').value),P=plan();busy=true;$('#download').disabled=true;log(t('building'));try{const blob=makeZip(buildEntries(P,name)),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name+'.zip';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);log(t('generated')+name+'.zip','ok');}catch(e){log(t('error')+e.message,'er');}finally{busy=false;$('#download').disabled=!(P.stream.size||P.meta.length);}});
$('#lang').addEventListener('click',()=>{lang=lang==='pt'?'en':'pt';$('#lang').textContent=lang==='pt'?'EN':'PT';$('#intro').textContent=t('intro');$('#inputTitle').textContent=t('input');$('#dropTitle').textContent=t('drop');$('#dropHint').textContent=t('hint');$('#browse').textContent=t('browse');$('#nameLabel').textContent=t('name');$('#consoleTitle').textContent=t('console');$('#download').textContent=t('download');$('#clear').textContent=t('clear');});
const params=new URLSearchParams(location.search),source=params.get('source');if(source){const box=$('#sourceBox');box.hidden=false;const label=document.createElement('div');label.textContent=t('source');box.appendChild(label);const a=document.createElement('a');a.href=source;a.textContent=source;a.target='_blank';a.rel='noopener noreferrer';box.appendChild(a);const p=document.createElement('div');p.textContent=t('sourceNote');p.style.marginTop='7px';box.appendChild(p);chrome.runtime.sendMessage({type:'MIST_GET_PAGE_INFO'},info=>{if(!info?.lastDownloadLinks?.length)return;const title=document.createElement('div');title.textContent=lang==='pt'?'Links de download detetados:':'Detected download links:';title.style.marginTop='10px';box.appendChild(title);for(const item of info.lastDownloadLinks){const row=document.createElement('div');row.style.marginTop='5px';const link=document.createElement('a');link.href=item.href;link.target='_blank';link.rel='noopener noreferrer';link.textContent=item.text||item.href;row.appendChild(link);box.appendChild(row);}});}
