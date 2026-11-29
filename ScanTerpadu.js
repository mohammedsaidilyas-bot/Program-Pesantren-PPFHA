/* Scan Terpadu PPFHA — modul terpisah, tidak mengubah portal lama. */
(function(){
'use strict';
const activities={jamaah:'Sholat Berjamaah','kitab-pagi':'Ngaji Kitab Pagi',albab:'Ngaji Kitab Metode Albab',alquran:"Ngaji Al-Qur'an",madrasiyah:'Madrasiyah'};
let modal=null,scanner=null,faceMode=false,busy=false,scanCooldown={},timer=null;
const $=s=>document.querySelector(s);
function jakarta(){const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jakarta',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());const v={};parts.forEach(p=>v[p.type]=p.value);return {day:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(v.weekday),time:v.hour+':'+v.minute};}
function activeNow(){
 const cfg=window.attendanceConfig||{},now=jakarta(),active=[];
 Object.keys(activities).forEach(key=>{
  if(key==='jamaah'){
   const sessions=cfg.jamaah||{};
   Object.keys(sessions).forEach(session=>{
    const s=sessions[session];if(!s||s.holidayToday||!s.startTime||!s.endTime)return;
    const days=s.days||[];if(days.length&&!days.map(Number).includes(now.day))return;
    if(now.time>=s.startTime&&now.time<=s.endTime)active.push({key,session});
   });
  }else{
   const s=cfg[key];if(!s||s.holidayToday||!s.startTime||!s.endTime)return;
   const days=s.days||[];if(days.length&&!days.map(Number).includes(now.day))return;
   if(now.time>=s.startTime&&now.time<=s.endTime)active.push({key,session:''});
  }
 });
 return active;
}
function activeLabel(item){return item.key==='jamaah'?'Sholat Berjamaah — '+(item.session||''):activities[item.key];}
function renderActive(){
 if(!modal)return;const list=activeNow(),el=modal.querySelector('#stActive');
 el.innerHTML=list.length?list.map(item=>'<div class="st-chip">● '+activeLabel(item)+'</div>').join(''):'<div class="st-empty">Tidak ada kegiatan yang sedang aktif menurut jadwal.</div>';
 modal.querySelector('#stHint').textContent=list.length?'Scan akan mencatat ke '+list.length+' kegiatan aktif.':'Scan dinonaktifkan sampai jadwal kegiatan aktif.';
}
async function studentName(nis){try{const r=await fetch('https://script.google.com/macros/s/AKfycbwgGOvBV8fKNBamDVYNBAgMeFS6-ld0nfjU2OCkbKFxTCEMSRZAf7nSW7Odj5OYxEWQ/exec?action=student&nis='+encodeURIComponent(nis)+'&_='+Date.now(),{cache:'no-store'});const j=await r.json();return j&&j.ok&&j.data?String(j.data.nama||''):'';}catch(e){return '';}}
function record(nis,method){
 const list=activeNow();if(!list.length)throw new Error('Saat ini tidak ada kegiatan absensi yang aktif.');
 const out=modal.querySelector('#stResult');out.innerHTML='<div style="font-size:13px;opacity:.8">'+method+' terbaca · pencatatan dimulai</div><div style="font-size:26px;font-weight:800;letter-spacing:1px;margin:6px 0">NIS '+nis+'</div><div id="stName" style="font-size:18px;margin-bottom:6px">Nama sedang dicari…</div><div id="stQueue" style="font-size:17px;font-weight:600">'+list.map(item=>'⏳ '+activeLabel(item)+' · mengirim').join('<br>')+'</div>';out.style.color='#86efac';
 const jobs=list.map(async item=>{try{await window.recordAttendanceScan(nis,item.key,new Date().toISOString());return '✓ '+activeLabel(item);}catch(e){return '✕ '+activeLabel(item)+': '+e.message;}});
 studentName(nis).then(name=>{if(modal&&modal.querySelector('#stName'))modal.querySelector('#stName').textContent=name||'Nama tidak tersedia';});
 Promise.all(jobs).then(results=>{if(!modal||!modal.querySelector('#stQueue'))return;modal.querySelector('#stQueue').innerHTML=results.join('<br>');modal.querySelector('#stQueue').style.color=results.some(x=>x.startsWith('✕'))?'#fca5a5':'#86efac';});
 return Promise.resolve();
}
function close(){if(timer)clearInterval(timer);timer=null;if(scanner){try{scanner.stop().catch(()=>{});scanner.clear();}catch(e){}}scanner=null;if(modal)modal.remove();modal=null;faceMode=false;window.__integratedFaceScan=null;}
function open(){
 if(modal)return;modal=document.createElement('div');modal.id='scanTerpaduModal';modal.style.cssText='position:fixed;inset:0;z-index:99999;background:#0b1720f2;display:flex;align-items:center;justify-content:center;padding:12px;color:white';
 modal.innerHTML='<div style="background:#13232e;border:1px solid #36515f;border-radius:18px;padding:16px;width:min(100%,650px);max-height:95vh;overflow:auto"><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">📷 Scan Terpadu</h2><button id="stClose" style="font-size:24px">×</button></div><p>Scan wajah atau QR KTS. Jadwal ditentukan otomatis.</p><h3>Kegiatan aktif</h3><div id="stActive" style="display:flex;flex-wrap:wrap;gap:8px"></div><p id="stHint"></p><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0"><button id="stFace" style="padding:12px;border-radius:10px">👤 Scan Wajah</button><button id="stQr" style="padding:12px;border-radius:10px">▦ Scan KTS (QR)</button></div><div id="stReader" style="display:none;min-height:220px"></div><div id="stResult" style="white-space:pre-wrap;margin-top:12px;padding:12px;background:#203a46;border-radius:10px"></div><button id="stStop" style="margin-top:10px;padding:10px;border-radius:10px">Hentikan Pemindai KTS</button></div>';
 document.body.appendChild(modal);modal.querySelector('#stClose').onclick=close;modal.querySelector('#stStop').onclick=stopQR;modal.querySelector('#stQr').onclick=startQR;modal.querySelector('#stFace').onclick=startFace;renderActive();timer=setInterval(renderActive,1000);
}
function stopQR(){if(scanner){scanner.stop().catch(()=>{});scanner.clear();scanner=null;}const r=modal&&modal.querySelector('#stReader');if(r)r.style.display='none';}
async function startQR(){
 if(!modal)return;const list=activeNow();if(!list.length){renderActive();return;}
 if(typeof window.Html5Qrcode!=='function'){modal.querySelector('#stResult').textContent='Library QR tidak tersedia. Muat ulang website dan coba kembali.';return;}
 stopQR();const reader=modal.querySelector('#stReader');reader.style.display='block';reader.innerHTML='<div id="stQrMount" style="width:100%"></div>';scanner=new Html5Qrcode('stQrMount');
 try{await scanner.start({facingMode:'environment'},{fps:10,qrbox:{width:240,height:240}},async decoded=>{const nis=String(decoded).replace(/\D/g,'');if(!nis)return;const now=Date.now();if(now-(scanCooldown[nis]||0)<12000)return;scanCooldown[nis]=now;try{await record(nis,'QR');}catch(e){modal.querySelector('#stResult').textContent='⚠ '+e.message;}},()=>{});}catch(e){modal.querySelector('#stResult').textContent='Kamera QR gagal: '+e.message;}
}
function startFace(){
 if(!modal)return;
 const list=activeNow();if(!list.length){renderActive();return;}
 // Jalur wajah dipisahkan: hentikan pemindai QR dan tutup UI Scan Terpadu
 // sebelum membuka modal FaceAttendance, tanpa mengubah portal kegiatan lama.
 if(scanner){try{scanner.stop().catch(()=>{});scanner.clear();}catch(e){}scanner=null;}
 if(timer){clearInterval(timer);timer=null;}
 const oldActivity=window.currentAttendanceActivity;
 window.__integratedFaceScan=async nis=>{
   const now=Date.now();if(now-(scanCooldown[nis]||0)<12000)return;
   scanCooldown[nis]=now;
   try{await record(nis,'Wajah');}catch(e){if(modal)modal.querySelector('#stResult').textContent='⚠ '+e.message;}
 };
 window.currentAttendanceActivity='__integrated__';
 const oldModal=modal;modal=null;if(oldModal)oldModal.remove();
 window.FaceAttendance.open();
 // Simpan activity sebelumnya agar tidak tertinggal nilai khusus Scan Terpadu.
 const faceRestoreTimer=setInterval(()=>{
   if(!document.querySelector('#faceVideo')){clearInterval(faceRestoreTimer);window.currentAttendanceActivity=oldActivity;window.__integratedFaceScan=null;}
 },500);
}
function install(){const list=$('#attendancePortalList');if(!list||$('#scanTerpaduCard'))return;const card=document.createElement('article');card.id='scanTerpaduCard';card.className='attendance-card';card.innerHTML='<div class="activity-icon">📷</div><h3>Scan Terpadu</h3><p>Scan wajah atau QR KTS untuk seluruh kegiatan yang sedang aktif.</p><button type="button" class="primary" id="openScanTerpadu">Buka Scan Terpadu →</button><small class="activity-status">Jadwal aktif dibaca otomatis</small>';list.prepend(card);card.querySelector('button').onclick=open;}
document.addEventListener('click',e=>{if(e.target&&e.target.closest('#openScanTerpadu'))open();});
document.addEventListener('DOMContentLoaded',install);setTimeout(install,1200);setInterval(install,3000);
window.ScanTerpadu={open,close,activeNow};
})();