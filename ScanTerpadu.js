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
    if(now.time>=s.startTime&&now.time<=s.endTime&&!active.includes(key))active.push(key);
   });
  }else{
   const s=cfg[key];if(!s||s.holidayToday||!s.startTime||!s.endTime)return;
   const days=s.days||[];if(days.length&&!days.map(Number).includes(now.day))return;
   if(now.time>=s.startTime&&now.time<=s.endTime)active.push(key);
  }
 });
 return active;
}
function renderActive(){
 if(!modal)return;const list=activeNow(),el=modal.querySelector('#stActive');
 el.innerHTML=list.length?list.map(k=>'<div class="st-chip">● '+activities[k]+'</div>').join(''):'<div class="st-empty">Tidak ada kegiatan yang sedang aktif menurut jadwal.</div>';
 modal.querySelector('#stHint').textContent=list.length?'Scan akan mencatat ke '+list.length+' kegiatan aktif.':'Scan dinonaktifkan sampai jadwal kegiatan aktif.';
}
async function studentName(nis){try{const r=await fetch('https://script.google.com/macros/s/AKfycbwgGOvBV8fKNBamDVYNBAgMeFS6-ld0nfjU2OCkbKFxTCEMSRZAf7nSW7Odj5OYxEWQ/exec?action=student&nis='+encodeURIComponent(nis)+'&_='+Date.now(),{cache:'no-store'});const j=await r.json();return j&&j.ok&&j.data?String(j.data.nama||''):'';}catch(e){return '';}}
async function record(nis,method){
 const list=activeNow();if(!list.length)throw new Error('Saat ini tidak ada kegiatan absensi yang aktif.');
 const out=modal.querySelector('#stResult');out.innerHTML='<div style="font-size:13px;opacity:.8">'+method+' terbaca · antrean pencatatan</div><div style="font-size:26px;font-weight:800;letter-spacing:1px;margin:6px 0">NIS '+nis+'</div><div id="stName" style="font-size:18px;margin-bottom:6px">Mencari nama…</div><div style="font-size:17px;font-weight:600">'+list.map(k=>'⏳ '+activities[k]).join('<br>')+'</div>';out.style.color='#86efac';
 const name=await studentName(nis);if(modal&&modal.querySelector('#stName'))modal.querySelector('#stName').textContent=name||'Nama belum ditemukan';
 const results=[];for(const activity of list){try{await window.recordAttendanceScan(nis,activity,new Date().toISOString());results.push('✓ '+activities[activity]);}catch(e){results.push('✕ '+activities[activity]+': '+e.message);}}
 if(modal){out.innerHTML='<div style="font-size:13px;opacity:.8">'+method+' terbaca</div><div style="font-size:26px;font-weight:800;letter-spacing:1px;margin:6px 0">NIS '+nis+'</div><div style="font-size:18px;font-weight:600;margin-bottom:6px">'+(name||'Nama belum ditemukan')+'</div><div style="font-size:17px;font-weight:600">'+results.join('<br>')+'</div>';out.style.color=results.some(x=>x.startsWith('✕'))?'#fca5a5':'#86efac';}
}
function close(){if(timer)clearInterval(timer);timer=null;if(scanner){try{scanner.stop().catch(()=>{});scanner.clear();}catch(e){}}scanner=null;if(modal)modal.remove();modal=null;faceMode=false;window.__integratedFaceScan=null;}
function open(){
 if(modal)return;modal=document.createElement('div');modal.id='scanTerpaduModal';modal.style.cssText='position:fixed;inset:0;z-index:99999;background:#0b1720f2;display:flex;align-items:center;justify-content:center;padding:12px;color:white';
 modal.innerHTML='<div style="background:#13232e;border:1px solid #36515f;border-radius:18px;padding:16px;width:min(100%,650px);max-height:95vh;overflow:auto"><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">📷 Scan Terpadu</h2><button id="stClose" style="font-size:24px">×</button></div><p>Scan wajah atau QR KTS. Jadwal ditentukan otomatis.</p><h3>Kegiatan aktif</h3><div id="stActive" style="display:flex;flex-wrap:wrap;gap:8px"></div><p id="stHint"></p><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0"><button id="stFace" style="padding:12px;border-radius:10px">👤 Scan Wajah</button><button id="stQr" style="padding:12px;border-radius:10px">▦ Scan QR</button></div><div id="stReader" style="display:none;min-height:220px"></div><div id="stResult" style="white-space:pre-wrap;margin-top:12px;padding:12px;background:#203a46;border-radius:10px"></div><button id="stStop" style="margin-top:10px;padding:10px;border-radius:10px">Hentikan Scan QR</button></div>';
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
 if(!modal)return;if(!activeNow().length){renderActive();return;}
 if(!window.FaceAttendance||!window.faceapi){modal.querySelector('#stResult').textContent='Modul pengenalan wajah belum siap.';return;}
 window.__integratedFaceScan=async nis=>{const now=Date.now();if(now-(scanCooldown[nis]||0)<12000)return;scanCooldown[nis]=now;try{await record(nis,'Wajah');}catch(e){if(modal)modal.querySelector('#stResult').textContent='⚠ '+e.message;}};
 modal.querySelector('#stResult').textContent='Mode wajah aktif. Arahkan wajah santri ke kamera. Jadwal aktif akan diperiksa setiap pencatatan.';
 // FaceAttendance uses its normal recognition camera; the hook redirects accepted NIS to this multi-activity module.
 window.currentAttendanceActivity='__integrated__';window.FaceAttendance.open();
}
function install(){const list=$('#attendancePortalList');if(!list||$('#scanTerpaduCard'))return;const card=document.createElement('article');card.id='scanTerpaduCard';card.className='attendance-card';card.innerHTML='<div class="activity-icon">📷</div><h3>Scan Terpadu</h3><p>Scan wajah atau QR untuk seluruh kegiatan yang sedang aktif.</p><button type="button" class="primary" id="openScanTerpadu">Buka Scan Terpadu →</button><small class="activity-status">Jadwal aktif dibaca otomatis</small>';list.prepend(card);card.querySelector('button').onclick=open;}
document.addEventListener('click',e=>{if(e.target&&e.target.closest('#openScanTerpadu'))open();});
document.addEventListener('DOMContentLoaded',install);setTimeout(install,1200);setInterval(install,3000);
window.ScanTerpadu={open,close,activeNow};
})();