/** FaceDatabaseConnector.gs
 * Modul khusus penyimpanan descriptor wajah ke Google Sheet.
 * Tidak mendefinisikan doGet/doPost dan tidak mengubah handler utama.
 * Fungsi ini baru digunakan setelah handler yang sudah ada mendelegasikan ke modul ini.
 */
const FACE_DB_CONNECTOR_SHEET_ID = '1JdBEnLlJHeIlb8XI8OoqzxTj84wYGkU2Hr0ySq6p6gA';
const FACE_DB_CONNECTOR_TAB = 'FaceDescriptors';
const FACE_DB_CONNECTOR_HEADERS = ['nis','descriptor','consent','consentAt','updatedAt','nama'];
const FACE_DB_CONNECTOR_STUDENT_ID = '1JmWFYwHcXGTEauL-t9bqNGPtnH_L1dlkmqJFwCPtvyo';
const FACE_DB_CONNECTOR_STUDENT_TAB = 'Uang Jajan Santri PPFHA';
function faceDbConnectorNameByNis_(nisValue) {
  const nis=faceDbConnectorNormalizeNis_(nisValue); if(!nis)return '';
  const ss=SpreadsheetApp.openById(FACE_DB_CONNECTOR_STUDENT_ID), sh=ss.getSheetByName(FACE_DB_CONNECTOR_STUDENT_TAB);
  if(!sh||sh.getLastRow()<2)return '';
  const rows=sh.getDataRange().getDisplayValues(), headers=rows[0].map(h=>String(h||'').toLowerCase().replace(/[^a-z0-9]/g,''));
  let ni=headers.indexOf('nis');if(ni<0)ni=headers.indexOf('nomorinduksantri');if(ni<0)ni=0;
  let nn=headers.indexOf('nama');if(nn<0)nn=headers.indexOf('namasantri');if(nn<0)nn=1;
  const row=rows.slice(1).find(r=>faceDbConnectorNormalizeNis_(r[ni])===nis);return row?String(row[nn]||'').trim():'';
}
function faceDbConnectorEnsureNameColumn_(sh){if(sh.getMaxColumns()<6)sh.insertColumnAfter(5);if(String(sh.getRange(1,6).getValue()).trim()!=='nama')sh.getRange(1,6).setValue('nama');}

function faceDbConnectorGetSheet_() {
  const ss = SpreadsheetApp.openById(FACE_DB_CONNECTOR_SHEET_ID);
  let sh = ss.getSheetByName(FACE_DB_CONNECTOR_TAB);
  if (!sh) {
    sh = ss.insertSheet(FACE_DB_CONNECTOR_TAB);
    sh.getRange(1,1,1,FACE_DB_CONNECTOR_HEADERS.length).setValues([FACE_DB_CONNECTOR_HEADERS]);
    sh.setFrozenRows(1);
  }
  if (sh.getLastRow() === 0) {
    sh.getRange(1,1,1,FACE_DB_CONNECTOR_HEADERS.length).setValues([FACE_DB_CONNECTOR_HEADERS]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function faceDbConnectorNormalizeNis_(value) {
  return String(value == null ? '' : value).trim().replace(/\D/g,'');
}

function faceDbConnectorList_() {
  const sh = faceDbConnectorGetSheet_();
  const last = sh.getLastRow();
  if (last < 2) return [];
  faceDbConnectorEnsureNameColumn_(sh); const rows = sh.getRange(2,1,last-1,6).getValues();
  for(let i=0;i<rows.length;i++){if(true){const nm=faceDbConnectorNameByNis_(rows[i][0]);if(nm){sh.getRange(i+2,6).setValue(nm);rows[i][5]=nm;}}}
  return rows.filter(r=>String(r[0]||'').trim()).map(r=>{
    let descriptor;
    try { descriptor=JSON.parse(String(r[1]||'[]')); }
    catch(e) { throw new Error('Descriptor rusak pada NIS '+r[0]); }
    if (!Array.isArray(descriptor)||descriptor.length!==128) throw new Error('Descriptor tidak valid pada NIS '+r[0]);
    return {nis:String(r[0]).trim(),nama:String(r[5]||faceDbConnectorNameByNis_(r[0])||''),descriptor:descriptor.map(Number)};
  });
}

function faceDbConnectorSave_(data) {
  data=data||{};
  const nis=faceDbConnectorNormalizeNis_(data.nis);
  const descriptor=data.descriptor;
  if (!nis || nis.length>20) throw new Error('NIS tidak valid.');
  if (data.consent!==true || !data.consentAt) throw new Error('Persetujuan dan waktu persetujuan wajib.');
  if (!Array.isArray(descriptor)||descriptor.length!==128||descriptor.some(v=>!isFinite(Number(v)))) throw new Error('Descriptor wajah harus berisi 128 angka valid.');
  const lock=LockService.getScriptLock();lock.waitLock(15000);
  try {
    const sh=faceDbConnectorGetSheet_(); faceDbConnectorEnsureNameColumn_(sh);
    const last=sh.getLastRow(), rows=last>1?sh.getRange(2,1,last-1,6).getValues():[];
    const index=rows.findIndex(r=>faceDbConnectorNormalizeNis_(r[0])===nis);
    // NIS yang sudah terdaftar dikunci: tidak boleh diperbarui/ditimpa dari formulir.
    if(index>=0) return {ok:false,error:'NIS '+nis+' sudah memiliki pendaftaran wajah. Hapus data wajah NIS ini terlebih dahulu jika memang ingin mengganti.'};
    // Cegah descriptor wajah yang sama/ sangat mirip didaftarkan menggunakan NIS berbeda.
    for(let i=0;i<rows.length;i++){
      const existingNis=faceDbConnectorNormalizeNis_(rows[i][0]);
      if(!existingNis)continue;
      let existingDescriptor;
      try{existingDescriptor=JSON.parse(String(rows[i][1]||'[]'))}catch(e){continue}
      if(!Array.isArray(existingDescriptor)||existingDescriptor.length!==128)continue;
      let sum=0;
      for(let j=0;j<128;j++){const d=Number(descriptor[j])-Number(existingDescriptor[j]);sum+=d*d;}
      const distance=Math.sqrt(sum);
      if(distance<0.42)return {ok:false,error:'Wajah ini sudah terdaftar pada NIS '+existingNis+'. Pendaftaran dengan NIS berbeda ditolak.'};
    }
    const nama=faceDbConnectorNameByNis_(nis); if(!nama) return {ok:false,error:'NIS '+nis+' tidak ditemukan pada database Uang Jajan Santri PPFHA.'};
    const row=[nis,JSON.stringify(descriptor.map(Number)),true,String(data.consentAt),new Date(),nama];
    sh.appendRow(row);
    SpreadsheetApp.flush();
    return {ok:true,nis:nis,nama:nama,updated:false,message:'Data wajah '+nama+' disimpan.'};
  } finally { lock.releaseLock(); }
}

function faceDbConnectorDelete_(nisValue) {
  const nis=faceDbConnectorNormalizeNis_(nisValue);
  if(!nis) throw new Error('NIS tidak valid.');
  const lock=LockService.getScriptLock();lock.waitLock(15000);
  try {
    const sh=faceDbConnectorGetSheet_(),last=sh.getLastRow(); faceDbConnectorEnsureNameColumn_(sh);
    if(last<2)return {ok:true,deleted:false,message:'Data tidak ditemukan.'};
    const rows=sh.getRange(2,1,last-1,FACE_DB_CONNECTOR_HEADERS.length).getValues();
    const index=rows.findIndex(r=>faceDbConnectorNormalizeNis_(r[0])===nis);
    if(index<0)return {ok:true,deleted:false,message:'Data tidak ditemukan.'};
    sh.deleteRow(index+2);SpreadsheetApp.flush();
    return {ok:true,deleted:true,message:'Data wajah dihapus.'};
  } finally {lock.releaseLock();}
}

/** Tes baca database (tidak mengubah data). Jalankan dari Apps Script editor. */
function faceDbConnectorTestRead() {
  const result={ok:true,spreadsheetId:FACE_DB_CONNECTOR_SHEET_ID,tab:FACE_DB_CONNECTOR_TAB,count:faceDbConnectorList_().length};
  Logger.log(JSON.stringify(result));return JSON.stringify(result);
}

/** Sinkronisasi manual seluruh nama ke kolom F. Jalankan fungsi ini dari editor Apps Script. */
function faceDbConnectorSyncNamesNow() {
  const sh=faceDbConnectorGetSheet_();
  faceDbConnectorEnsureNameColumn_(sh);
  const last=sh.getLastRow();
  if(last<2)return {ok:true,updated:0,missing:[]};
  const rows=sh.getRange(2,1,last-1,6).getValues();
  let updated=0;const missing=[];
  for(let i=0;i<rows.length;i++){
    const nis=faceDbConnectorNormalizeNis_(rows[i][0]);
    if(!nis)continue;
    try{
      const nama=faceDbConnectorNameByNis_(nis);
      if(nama){sh.getRange(i+2,6).setValue(nama);updated++;}
      else missing.push(nis);
    }catch(err){missing.push(nis+' (error: '+err.message+')');}
  }
  SpreadsheetApp.flush();
  const result={ok:true,updated:updated,missing:missing};
  Logger.log(JSON.stringify(result));return result;
}
