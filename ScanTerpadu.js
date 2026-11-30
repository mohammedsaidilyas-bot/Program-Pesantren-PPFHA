/* Face ID + QR KTS — dua portal independen, jadwal aktif bersama. */
(function(){
'use strict';
const activities={jamaah:'Sholat Berjamaah','kitab-pagi':'Ngaji Kitab Pagi',albab:'Ngaji Kitab Metode Albab',alquran:"Ngaji Al-Qur'an",madrasiyah:'Madrasiyah'};
let qrModal=null,scanner=null,refresh=null,faceRestore=null,cooldown={};
function jakarta(){const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jakarta',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());const v={};parts.forEach(p=>v[p.type]=p.value);return {day:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(v.weekday),time:v.hour+':'+v.minute};}
function activeNow(){const cfg=window.attendanceConfig||{},now=jakarta(),active=[];Object.keys(activities).forEach(key=>{if(key==='jamaah'){const sessions=cfg.jamaah||{};Object.keys(sessions).forEach(session=>{const s=sessions[session];if(!s||s.holidayToday||!s.startTime||!s.endTime)return;const days=s.days||[];if(days.length&&!days.map(Number).includes(now.day))return;if(now.time>=s.startTime&&now.time<=s.endTime)active.push({key,session});});}else{const s=cfg[key];if(!s||s.holidayToday||!s.startTime||!s.endTime)return;const days=s.days||[];if(days.length&&!days.map(Number).includes(now.day))return;if(now.time>=s.startTime&&now.time<=s.endTime)active.push({key,session:''});}});return active;}
function label(i){return i.key==='jamaah'?'Sholat Berjamaah — '+i.session:activities[i.key];}
function activeHtml(){const a=activeNow();return a.length?a.map(i=>'• '+label(i)).join('<br>'):'Tidak ada kegiatan yang sedang aktif.';}
async function multiRecord(nis,method,target){const a=activeNow();if(!a.length)throw new Error('Tidak ada kegiatan absensi yang aktif saat ini.');target.innerHTML='<b>'+method+' diterima · NIS '+nis+'</b><br>'+a.map(i=>'⏳ '+label(i)).join('<br>');const outcomes=await Promise.all(a.map(async i=>{try{await window.recordAttendanceScan(nis,i.key,new Date().toISOString());return '✓ '+label(i);}catch(e){return '✕ '+label(i)+' : '+e.message;}}));target.innerHTML='<b>'+method+' · NIS '+nis+'</b><br>'+outcomes.join('<br>');}
function closeQR(){if(refresh)clearInterval(refresh);refresh=null;if(scanner){try{scanner.stop().catch(()=>{});scanner.clear();}catch(e){}scanner=null;}if(qrModal)qrModal.remove();qrModal=null;}
function openQR(){if(qrModal)return;qrModal=document.createElement('div');qrModal.id='qrKtsPortalModal';qrModal.style.cssText='position:fixed;inset:0;z-index:99999;background:#0b1720f2;display:flex;align-items:center;justify-content:center;padding:12px;color:white';qrModal.innerHTML='<div style="background:#13232e;border:1px solid #36515f;border-radius:18px;padding:16px;width:min(100%,650px);max-height:95vh;overflow:auto"><div style="display:flex;justify-content:space-between"><h2>▦ QR KTS</h2><button id="qrKtsClose" style="font-size:24px">×</button></div><p>Scan KTS akan mencatat seluruh kegiatan yang sedang aktif.</p><h3>Kegiatan aktif</h3><div id="qrKtsActive">'+activeHtml()+'</div><div id="qrKtsReader" style="min-height:220px;margin-top:12px"></div><div id="qrKtsResult" style="padding:12px;margin-top:10px;background:#203a46;border-radius:10px"></div><button id="qrKtsStop" style="padding:10px;margin-top:8px">Hentikan kamera</button></div>';document.body.appendChild(qrModal);qrModal.querySelector('#qrKtsClose').onclick=closeQR;qrModal.querySelector('#qrKtsStop').onclick=closeQR;refresh=setInterval(()=>{if(qrModal)qrModal.querySelector('#qrKtsActive').innerHTML=activeHtml();},1000);startQRReader();}
async function startQRReader(){const mount=qrModal.querySelector('#qrKtsReader');if(!activeNow().length){mount.innerHTML='Jadwal belum aktif';return;}if(typeof window.Html5Qrcode!=='function'){mount.innerHTML='Library QR tidak tersedia';return;}mount.innerHTML='<div id="qrKtsMount"></div>';scanner=new Html5Qrcode('qrKtsMount');try{await scanner.start({facingMode:'environment'},{fps:10,qrbox:{width:240,height:240}},async decoded=>{const nis=String(decoded).replace(/\\D/g,'');if(!nis)return;const now=Date.now();if(now-(cooldown[nis]||0)<12000)return;cooldown[nis]=now;try{await multiRecord(nis,'QR KTS',qrModal.querySelector('#qrKtsResult'));}catch(e){qrModal.querySelector('#qrKtsResult').textContent='⚠ '+e.message;}},()=>{});}catch(e){mount.innerHTML='Kamera QR gagal: '+e.message;}}
function loadScript(src,check){
 return new Promise((resolve,reject)=>{
  if(check()){resolve();return;}
  const s=document.createElement('script');s.src=src;s.async=true;
  s.onload=()=>check()?resolve():reject(new Error('Script termuat tetapi modul tidak tersedia: '+src));
  s.onerror=()=>reject(new Error('Gagal memuat script: '+src));
  document.head.appendChild(s);
 });
}
async function ensureFaceModule(){
 if(!window.faceapi||!window.faceapi.nets){
  await loadScript('https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/dist/face-api.min.js',()=>!!(window.faceapi&&window.faceapi.nets));
 }
 if(!window.FaceAttendance||typeof window.FaceAttendance.open!=='function'){
  await loadScript('/FaceAttendance.js?v=19',()=>!!(window.FaceAttendance&&typeof window.FaceAttendance.open==='function'));
 }
 if(!window.faceapi||!window.faceapi.nets)throw new Error('Library face-api belum tersedia.');
 if(!window.FaceAttendance||typeof window.FaceAttendance.open!=='function')throw new Error('Modul FaceAttendance tidak berhasil menginisialisasi.');
}
async function openFace(){
 try{
  const btn=document.querySelector('#openFaceIdPortal');if(btn){btn.disabled=true;btn.textContent='Memuat Face ID…';}
  await ensureFaceModule();
  window.__integratedFaceScan=async function(nis){const stamp=Date.now();if(stamp-(cooldown[nis]||0)<12000)return;cooldown[nis]=stamp;const msg=document.querySelector('#faceMsg');await multiRecord(String(nis),'Face ID',msg||document.body);};
  window.FaceAttendance.open();
  if(faceRestore)clearInterval(faceRestore);
  faceRestore=setInterval(function(){if(!document.querySelector('#faceVideo')){clearInterval(faceRestore);faceRestore=null;window.__integratedFaceScan=null;}},700);
 }catch(err){alert('Face ID gagal dimuat: '+(err.message||err));}
 finally{const btn=document.querySelector('#openFaceIdPortal');if(btn){btn.disabled=false;btn.textContent='Buka Face ID →';}}
}
function install(){const list=document.querySelector('#attendancePortalList');if(!list)return;const old=list.querySelector('#scanTerpaduCard');if(old)old.remove();if(list.querySelector('#faceIdPortalCard')&&list.querySelector('#qrKtsPortalCard'))return;const face=document.createElement('article');face.id='faceIdPortalCard';face.className='attendance-card';face.innerHTML='<div class="activity-icon">👤</div><h3>Face ID</h3><p>Absensi pengenalan wajah ke seluruh kegiatan aktif.</p><button type="button" class="primary" id="openFaceIdPortal">Buka Face ID →</button><small class="activity-status">Jadwal aktif dibaca otomatis</small>';const qr=document.createElement('article');qr.id='qrKtsPortalCard';qr.className='attendance-card';qr.innerHTML='<div class="activity-icon">▦</div><h3>QR KTS</h3><p>Absensi menggunakan QR KTS ke seluruh kegiatan aktif.</p><button type="button" class="primary" id="openQrKtsPortal">Buka QR KTS →</button><small class="activity-status">Jadwal aktif dibaca otomatis</small>';list.prepend(qr);list.prepend(face);face.querySelector('button').onclick=function(e){e.preventDefault();e.stopPropagation();openFace();};qr.querySelector('button').onclick=function(e){e.preventDefault();e.stopPropagation();openQR();};}
document.addEventListener('click',function(e){const b=e.target&&e.target.closest?e.target.closest('#openFaceIdPortal'):null;if(b){e.preventDefault();e.stopPropagation();openFace();}},true);document.addEventListener('DOMContentLoaded',install);setTimeout(install,1200);setInterval(install,3000);window.ScanTerpadu={activeNow,openFace,openQR:openQR,closeQR};})();
