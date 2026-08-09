/* Camp Spreadsheet Reader V27.1
 * Local-first XLSX / CSV reader for admin imports.
 * Avoids relying on dynamic ESM imports from third-party CDNs.
 */
(function(global){
  'use strict';

  const UTF8 = new TextDecoder('utf-8');
  const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  let classicSheetJsPromise = null;

  function extension(name){
    const m=String(name||'').toLowerCase().match(/\.([a-z0-9]+)$/);
    return m?m[1]:'';
  }

  function decodeBytes(bytes){
    const u=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);
    if(u.length>=2&&u[0]===0xFF&&u[1]===0xFE) return new TextDecoder('utf-16le').decode(u.subarray(2));
    if(u.length>=2&&u[0]===0xFE&&u[1]===0xFF) return new TextDecoder('utf-16be').decode(u.subarray(2));
    if(u.length>=3&&u[0]===0xEF&&u[1]===0xBB&&u[2]===0xBF) return UTF8.decode(u.subarray(3));
    return UTF8.decode(u);
  }

  function xmlDoc(text,type='application/xml'){
    const doc=new DOMParser().parseFromString(text,type);
    if(type!=='text/html'&&doc.getElementsByTagName('parsererror').length) throw new Error('קובץ האקסל מכיל XML לא תקין.');
    return doc;
  }

  function countDelimiter(line,delimiter){
    let n=0,quoted=false;
    for(let i=0;i<line.length;i++){
      const c=line[i];
      if(c==='"'){
        if(quoted&&line[i+1]==='"'){i++;continue;}
        quoted=!quoted;
      }else if(!quoted&&c===delimiter)n++;
    }
    return n;
  }

  function detectDelimiter(text){
    const sample=String(text||'').split(/\r?\n/).slice(0,5).join('\n');
    const candidates=[',','\t',';','|'];
    let best=',',score=-1;
    for(const d of candidates){const s=countDelimiter(sample,d);if(s>score){score=s;best=d;}}
    return best;
  }

  function parseDelimited(text,delimiter){
    text=String(text||'').replace(/^\uFEFF/,'');
    delimiter=delimiter||detectDelimiter(text);
    const rows=[];let row=[],cell='',quoted=false;
    for(let i=0;i<text.length;i++){
      const c=text[i];
      if(quoted){
        if(c==='"'){
          if(text[i+1]==='"'){cell+='"';i++;}
          else quoted=false;
        }else cell+=c;
      }else if(c==='"')quoted=true;
      else if(c===delimiter){row.push(cell);cell='';}
      else if(c==='\n'){
        row.push(cell.replace(/\r$/,''));cell='';
        if(row.some(v=>String(v).trim()))rows.push(row);
        row=[];
      }else cell+=c;
    }
    row.push(cell.replace(/\r$/,''));
    if(row.some(v=>String(v).trim()))rows.push(row);
    return rows;
  }

  function parseTextSpreadsheet(text){
    const trimmed=String(text||'').trimStart();
    if(!trimmed.startsWith('<')) return parseDelimited(text);
    if(/<table[\s>]/i.test(trimmed)){
      const doc=xmlDoc(text,'text/html'),table=doc.querySelector('table');
      if(!table)return [];
      return [...table.querySelectorAll('tr')].map(tr=>[...tr.querySelectorAll('th,td')].map(td=>td.textContent||'')).filter(r=>r.some(v=>String(v).trim()));
    }
    const doc=xmlDoc(text);
    const rows=[...doc.getElementsByTagName('Row')];
    if(rows.length){
      return rows.map(row=>[...row.getElementsByTagName('Cell')].map(cell=>{
        const data=cell.getElementsByTagName('Data')[0];
        return data?data.textContent||'':cell.textContent||'';
      })).filter(r=>r.some(v=>String(v).trim()));
    }
    return [];
  }

  function u16(v,o){return v.getUint16(o,true)}
  function u32(v,o){return v.getUint32(o,true)}

  function findEocd(view){
    const min=Math.max(0,view.byteLength-0xFFFF-22);
    for(let i=view.byteLength-22;i>=min;i--)if(u32(view,i)===0x06054b50)return i;
    return -1;
  }

  function normalizePath(path){
    const parts=[];
    for(const p of String(path||'').replace(/\\/g,'/').split('/')){
      if(!p||p==='.')continue;
      if(p==='..')parts.pop(); else parts.push(p);
    }
    return parts.join('/');
  }

  async function inflateRaw(bytes){
    if(typeof DecompressionStream!=='function') throw new Error('הדפדפן אינו תומך בפריסת XLSX מקומית.');
    let stream;
    try{stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));}
    catch{throw new Error('הדפדפן אינו תומך בפריסת XLSX מקומית.');}
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function openZip(buffer){
    const bytes=new Uint8Array(buffer),view=new DataView(buffer);
    const eocd=findEocd(view);
    if(eocd<0)throw new Error('הקובץ אינו XLSX תקין.');
    const total=u16(view,eocd+10),centralOffset=u32(view,eocd+16),entries=new Map();
    let p=centralOffset;
    for(let i=0;i<total;i++){
      if(p+46>view.byteLength||u32(view,p)!==0x02014b50)throw new Error('מבנה ZIP של קובץ ה־XLSX אינו תקין.');
      const method=u16(view,p+10),compressedSize=u32(view,p+20),nameLen=u16(view,p+28),extraLen=u16(view,p+30),commentLen=u16(view,p+32),localOffset=u32(view,p+42);
      const name=decodeBytes(bytes.subarray(p+46,p+46+nameLen));
      entries.set(normalizePath(name),{method,compressedSize,localOffset});
      p+=46+nameLen+extraLen+commentLen;
    }
    return {
      has:name=>entries.has(normalizePath(name)),
      async read(name){
        name=normalizePath(name);const e=entries.get(name);if(!e)throw new Error(`חסר רכיב בקובץ: ${name}`);
        const lo=e.localOffset;
        if(lo+30>view.byteLength||u32(view,lo)!==0x04034b50)throw new Error('מבנה XLSX פגום.');
        const nameLen=u16(view,lo+26),extraLen=u16(view,lo+28),start=lo+30+nameLen+extraLen,end=start+e.compressedSize;
        if(end>bytes.length)throw new Error('קובץ XLSX נחתך או פגום.');
        const data=bytes.subarray(start,end);
        if(e.method===0)return new Uint8Array(data);
        if(e.method===8)return inflateRaw(data);
        throw new Error(`שיטת דחיסה לא נתמכת (${e.method}).`);
      }
    };
  }

  function firstByTag(doc,tag){return doc.getElementsByTagName(tag)[0]||null}
  function relationshipId(node){return node.getAttribute('r:id')||node.getAttributeNS(REL_NS,'id')||''}
  function columnIndex(ref){
    const m=String(ref||'').match(/^([A-Z]+)/i);if(!m)return 0;
    let n=0;for(const ch of m[1].toUpperCase())n=n*26+(ch.charCodeAt(0)-64);return Math.max(0,n-1);
  }
  function cellText(cell,shared){
    const t=cell.getAttribute('t')||'';
    if(t==='inlineStr')return [...cell.getElementsByTagName('t')].map(x=>x.textContent||'').join('');
    const v=firstByTag(cell,'v');const raw=v?v.textContent||'':'';
    if(t==='s'){const idx=Number(raw);return Number.isInteger(idx)&&shared[idx]!=null?shared[idx]:raw;}
    if(t==='b')return raw==='1'?'TRUE':'FALSE';
    return raw;
  }

  async function parseXlsxNative(buffer){
    const zip=await openZip(buffer);
    const readText=async path=>decodeBytes(await zip.read(path));
    const workbook=xmlDoc(await readText('xl/workbook.xml'));
    const sheet=workbook.getElementsByTagName('sheet')[0];
    if(!sheet)throw new Error('לא נמצא גיליון בקובץ.');
    const sheetName=sheet.getAttribute('name')||'גיליון 1',rid=relationshipId(sheet);
    const rels=xmlDoc(await readText('xl/_rels/workbook.xml.rels'));
    let target='';
    for(const rel of [...rels.getElementsByTagName('Relationship')])if(rel.getAttribute('Id')===rid){target=rel.getAttribute('Target')||'';break;}
    if(!target)target='worksheets/sheet1.xml';
    const sheetPath=target.startsWith('/')?normalizePath(target.slice(1)):normalizePath('xl/'+target);
    let shared=[];
    if(zip.has('xl/sharedStrings.xml')){
      const sharedDoc=xmlDoc(await readText('xl/sharedStrings.xml'));
      shared=[...sharedDoc.getElementsByTagName('si')].map(si=>[...si.getElementsByTagName('t')].map(t=>t.textContent||'').join(''));
    }
    const sheetDoc=xmlDoc(await readText(sheetPath)),matrix=[];
    for(const row of [...sheetDoc.getElementsByTagName('row')]){
      const out=[];
      for(const cell of [...row.getElementsByTagName('c')])out[columnIndex(cell.getAttribute('r'))]=cellText(cell,shared);
      if(out.some(v=>String(v??'').trim()))matrix.push(out.map(v=>v??''));
    }
    return {matrix,sheetName,engine:'local-xlsx'};
  }

  function loadClassicSheetJS(){
    if(global.XLSX)return Promise.resolve(global.XLSX);
    if(classicSheetJsPromise)return classicSheetJsPromise;
    classicSheetJsPromise=new Promise((resolve,reject)=>{
      const s=document.createElement('script');let done=false;
      const finish=(fn,value)=>{if(done)return;done=true;clearTimeout(timer);fn(value)};
      const timer=setTimeout(()=>finish(reject,new Error('ספריית Excel החיצונית לא נטענה.')),12000);
      s.src='https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';s.async=true;
      s.onload=()=>global.XLSX?finish(resolve,global.XLSX):finish(reject,new Error('ספריית Excel נטענה ללא XLSX.'));
      s.onerror=()=>finish(reject,new Error('לא ניתן להתחבר לספריית Excel החיצונית.'));
      document.head.appendChild(s);
    });
    return classicSheetJsPromise;
  }

  async function parseWithClassic(file,buffer){
    const XLSX=await loadClassicSheetJS();
    const wb=XLSX.read(buffer,{type:'array',cellDates:false});
    const sheetName=wb.SheetNames[0];if(!sheetName)throw new Error('לא נמצא גיליון בקובץ.');
    return {matrix:XLSX.utils.sheet_to_json(wb.Sheets[sheetName],{header:1,defval:'',raw:false,blankrows:false}),sheetName,engine:'sheetjs-classic'};
  }

  async function read(file){
    if(!file)throw new Error('לא נבחר קובץ.');
    const ext=extension(file.name),buffer=await file.arrayBuffer(),bytes=new Uint8Array(buffer);
    if(ext==='csv'||ext==='txt')return {matrix:parseDelimited(decodeBytes(bytes)),sheetName:'CSV',engine:'local-csv'};
    if(ext==='xlsx'){
      try{return await parseXlsxNative(buffer);}
      catch(nativeError){
        try{return await parseWithClassic(file,buffer);}
        catch{throw new Error(`${nativeError.message} נסו לשמור את הקובץ מחדש כ־XLSX או CSV.`);}
      }
    }
    if(ext==='xls'){
      const ole=bytes.length>=8&&bytes[0]===0xD0&&bytes[1]===0xCF&&bytes[2]===0x11&&bytes[3]===0xE0;
      if(!ole){
        const text=decodeBytes(bytes),matrix=parseTextSpreadsheet(text);
        if(matrix.length)return {matrix,sheetName:'גיליון 1',engine:'local-text'};
      }
      try{return await parseWithClassic(file,buffer);}
      catch{throw new Error('קובץ XLS ישן דורש ספריית תאימות שלא זמינה כרגע. שמרו אותו כ־XLSX או CSV ונסו שוב.');}
    }
    throw new Error('סוג קובץ לא נתמך. יש לבחור XLSX, XLS או CSV.');
  }

  function excelDate(value){
    const s=String(value??'').trim();
    if(!/^\d+(?:\.\d+)?$/.test(s))return s;
    const n=Number(s);if(n<10000||n>90000)return s;
    const d=new Date(Date.UTC(1899,11,30)+Math.floor(n)*86400000);
    return Number.isNaN(d.getTime())?s:d.toISOString().slice(0,10);
  }

  global.CampSpreadsheet={read,parseDelimited,excelDate};
})(globalThis);
