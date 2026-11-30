/* FaceAttendance.js — isolated facial enrollment/recognition, integrated and legacy portals. */
(function(){
'use strict';
const API='/api/face';
const MODEL='https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js@master/weights/';
let stream=null,video=null,loopTimer=null,modal=null,busy=false,enrollPauseUntil=0,descriptors=[],cameraMode='user',scheduleTimer=null;
function close(){if(loopTimer)clearTimeout(loopTimer);loopTimer=null;if(scheduleTimer)clearInterval(scheduleTimer);scheduleTimer=null;if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;if(modal)modal.remove();modal=null;video=null;busy=false}
function request(action,data,key){
 return fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,apiKey:key,data})})
 .then(async r=>{const j=await r.json().catch(()=>null);if(!j)throw new Error('Proxy tidak mengirim JSON (HTTP '+r.status+').');if(j.ok!==true){let detail=j.error||((j.data&&j.data.error)||('HTTP '+r.status));if(j.data&&j.data.error)detail+=' | Apps Script: '+j.data.error;if(j.responsePreview)detail+=' | respons: '+j.responsePreview;if(j.contentType)detail+=' | tipe: '+j.contentType;if(j.finalUrl)detail+=' | URL: '+j.finalUrl;if(j.upstreamStatus)detail+=' | status Google: '+j.upstreamStatus;throw new Error(detail);}return j.data||j;});
}
function open(){
 if(modal){return;}
 if(!window.currentAttendanceActivity&&typeof window.__integratedFaceScan!=='function'){alert('Buka portal kegiatan absensi terlebih dahulu.');return}
 if(!window.faceapi||!window.faceapi.nets){alert('Library pengenalan wajah belum berhasil dimuat. Muat ulang halaman dan periksa koneksi internet.');return}
 modal=document.createElement('div');modal.style.cssText='position:fixed;inset:0;z-index:2147483000;background:#0b1720f5;display:flex;align-items:center;justify-content:center;padding:14px;color:white;visibility:visible;opacity:1';
 modal.innerHTML='<div style="background:#13232e;border:1px solid #36515f;border-radius:20px;padding:18px;width:min(100%,560px);max-height:95vh;overflow:auto"><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">Absensi Wajah</h2><button id="faceClose" style="font-size:24px">×</button></div><p style="color:#c4d6df">Arahkan wajah ke kamera. Masukkan NIS untuk pendaftaran.</p><div id="faceActiveSchedule" style="margin:10px 0 12px;padding:12px;border-radius:12px;background:#203a46;color:#e3f5ec"><b>Kegiatan aktif sekarang</b><div id="faceActiveList" style="margin-top:6px">Memeriksa jadwal…</div></div><video id="faceVideo" autoplay muted playsinline style="width:100%;border-radius:14px;background:#000;margin-top:10px"></video><button id="faceSwitch" style="margin-top:8px;padding:10px 14px;border-radius:10px;background:#245b48;color:white">↔ Ganti Kamera</button><div style="display:flex;gap:8px;margin-top:12px"><input id="faceNis" inputmode="numeric" placeholder="NIS santri" style="min-width:0;flex:1;padding:12px;border-radius:10px"><button id="faceEnroll" style="padding:12px;border-radius:10px">Daftarkan wajah</button></div><label style="display:flex;gap:9px;align-items:flex-start;margin-top:12px;font-size:13px;color:#d4e3e8"><input id="faceConsent" type="checkbox" style="margin-top:3px">Saya menyatakan santri telah diberi penjelasan dan menyetujui pendaftaran biometrik secara sukarela. Absensi KTS tetap tersedia sebagai alternatif.</label><div id="faceMsg" style="padding:12px;color:#b9e3cf">Memuat kamera dan database wajah Google…</div><div id="faceQueue" style="max-height:120px;overflow:auto;margin-top:8px"></div><div style="font-size:12px;color:#a9bdc9">Pendaftaran wajah disimpan langsung ke Google Sheets database pusat. Absensi KTS tetap tersedia sebagai alternatif.</div></div>';
 document.body.appendChild(modal);video=modal.querySelector('#faceVideo');refreshFaceSchedule();scheduleTimer=setInterval(refreshFaceSchedule,1000);modal.querySelector('#faceClose').onclick=close;modal.querySelector('#faceEnroll').onclick=enroll;modal.querySelector('#faceSwitch').onclick=switchCamera;cameraMode=defaultCamera();start();
}
function refreshFaceSchedule(){
 const el=modal&&modal.querySelector('#faceActiveList');
 if(!el)return;
 try{
  const items=window.ScanTerpadu&&typeof window.ScanTerpadu.activeNow==='function'?window.ScanTerpadu.activeNow():[];
  el.innerHTML=items.length?items.map(function(i){
   let text=i.key==='jamaah'?'Sholat Berjamaah — '+i.session:({'kitab-pagi':'Ngaji Kitab Pagi',albab:'Ngaji Kitab Metode Albab',alquran:"Ngaji Al-Qur’an",madrasiyah:'Madrasiyah'}[i.key]||i.key);
   return '• '+text;
  }).join('<br>'):'Tidak ada kegiatan yang sedang aktif.';
 }catch(e){el.textContent='Jadwal aktif belum dapat dibaca.';}
}
function defaultCamera(){
 const ua=navigator.userAgent||'',isTablet=/tablet|ipad/i.test(ua)||(/android/i.test(ua)&&!/mobile/i.test(ua));
 return isTablet?'user':'environment';
}
async function switchCamera(){
 if(!modal||busy)return;
 const msg=modal.querySelector('#faceMsg');cameraMode=cameraMode==='user'?'environment':'user';
 if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;
 msg.textContent='Mengganti kamera…';
 try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:cameraMode}},audio:false});video.srcObject=stream;await video.play();if(video.readyState<2)await new Promise(resolve=>{let done=false;const finish=()=>{if(done)return;done=true;video.removeEventListener('loadeddata',finish);resolve()};video.addEventListener('loadeddata',finish,{once:true});setTimeout(finish,5000)});msg.textContent='Kamera '+(cameraMode==='environment'?'belakang':'depan')+' aktif. Database wajah tetap dimuat.';if(!loopTimer&&!busy)recognitionLoop();}
 catch(e){cameraMode=cameraMode==='user'?'environment':'user';msg.textContent='Kamera tidak dapat diganti: '+e.message;}
}
async function start(){
 const msg=modal.querySelector('#faceMsg');
 try{
  msg.textContent='Meminta akses kamera… Jika Android meminta izin, pilih Izinkan.';
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw new Error('Browser tidak mendukung kamera (getUserMedia). Buka melalui HTTPS dan browser modern.');
  const cameraPromise=navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:cameraMode},width:{ideal:640},height:{ideal:480}},audio:false});
  stream=await Promise.race([cameraPromise,new Promise((_,reject)=>setTimeout(()=>reject(new Error('Permintaan kamera lebih dari 15 detik. Periksa izin kamera browser/Android atau kamera sedang dipakai aplikasi lain.')),15000))]);
  if(!modal)return;
  video.srcObject=stream;await video.play();
  msg.textContent='✓ Kamera menyala. Memuat model pengenalan…';
  const modelPromise=Promise.all([window.faceapi.nets.tinyFaceDetector.loadFromUri(MODEL),window.faceapi.nets.faceLandmark68Net.loadFromUri(MODEL),window.faceapi.nets.faceRecognitionNet.loadFromUri(MODEL)]);
  await Promise.race([modelPromise,new Promise((_,reject)=>setTimeout(()=>reject(new Error('Model wajah tidak selesai dimuat dalam 25 detik. Periksa internet/CDN.')),25000))]);
  msg.textContent='Model siap. Mengambil database wajah…';
  let key=sessionStorage.getItem('ppfha_admin_key')||'';
  if(!key){key=prompt('Masukkan kunci pengurus:')||'';if(key){key=key.trim();sessionStorage.setItem('ppfha_admin_key',key)}}
  if(!key){descriptors=[];msg.textContent='Kamera dan model siap; database belum dimuat karena kunci tidak dimasukkan.';return}
  try{
   const res=await request('faceList',{},key);
   if(!res||res.ok!==true)throw new Error((res&&res.error)||'Server tidak mengonfirmasi database wajah.');
   descriptors=Array.isArray(res.data)?res.data:[];
   msg.textContent='✓ Kamera + model aktif. '+descriptors.length+' wajah tersedia. '+(descriptors.length?'Arahkan wajah santri ke kamera.':'Database kosong—daftarkan wajah terlebih dahulu.');
   recognitionLoop();
  }catch(err){descriptors=[];msg.textContent='Kamera dan model siap, tetapi database gagal: '+err.message;}
 }catch(e){if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}if(modal)msg.textContent='✕ '+e.message;}
}
async function detect(){return window.faceapi.detectSingleFace(video,new window.faceapi.TinyFaceDetectorOptions({inputSize:320,scoreThreshold:.5})).withFaceLandmarks().withFaceDescriptor()}
async function enroll(){
 if(busy)return;busy=true;const msg=modal.querySelector('#faceMsg');
 try{
 const nis=modal.querySelector('#faceNis').value.trim().replace(/\D/g,'');if(!nis){msg.textContent='Masukkan NIS terlebih dahulu.';return}
 // Block duplicate NIS immediately using the already-loaded central database, before camera capture or API save.
 if(descriptors.some(x=>String(x.nis).trim().replace(/\D/g,'')===nis)){msg.textContent='✕ NIS '+nis+' sudah terdaftar wajah. Hapus pendaftaran lama terlebih dahulu jika ingin mendaftarkan ulang.';return}
 if(!modal.querySelector('#faceConsent').checked){msg.textContent='Centang persetujuan terlebih dahulu.';return}
 const result=await detect();if(!result){msg.textContent='Wajah belum terdeteksi. Posisikan wajah dengan pencahayaan baik.';return}
 let key=sessionStorage.getItem('ppfha_admin_key')||'';
 if(!key){key=prompt('Masukkan kunci pengurus:')||'';if(key){key=key.trim();sessionStorage.setItem('ppfha_admin_key',key)}}
 if(!key){msg.textContent='Pendaftaran dibatalkan.';return}
 msg.textContent='Memverifikasi dan menyimpan descriptor…';
 const payload={nis,descriptor:Array.from(result.descriptor),consent:true,consentAt:new Date().toISOString()};
 const res=await request('faceEnroll',payload,key);
 if(!res||res.ok!==true)throw new Error((res&&res.error)||'Server tidak mengonfirmasi penyimpanan.');
 // Read back from central sheet before declaring success.
 const verify=await request('faceList',{},key);
 if(!verify||verify.ok!==true||!Array.isArray(verify.data)||!verify.data.some(x=>String(x.nis)===nis&&Array.isArray(x.descriptor)&&x.descriptor.length===128))
   throw new Error('Pendaftaran terkirim, tetapi verifikasi baca ulang dari Google Sheet gagal. Jangan daftar ulang; periksa server.');
 descriptors=verify.data;
 enrollPauseUntil=Date.now()+15000;
 const saved=descriptors.find(x=>String(x.nis)===nis),savedName=saved&&saved.nama?String(saved.nama):'';
 msg.textContent='✓ TERKONFIRMASI: '+(savedName?savedName+' · ':'')+'NIS '+nis+' tersimpan di FaceDescriptors. Tunggu 15 detik sebelum pengenalan.';
 }catch(e){msg.textContent='Pendaftaran gagal: '+e.message}finally{busy=false}
}
function studentName(nis){const rec=descriptors.find(x=>String(x.nis)===String(nis));return rec?(rec.nama||rec.name||rec.namaSantri||rec.studentName||'') : '';}
function activeActivityLabels(){try{const items=window.ScanTerpadu&&typeof window.ScanTerpadu.activeNow==='function'?window.ScanTerpadu.activeNow():[];return items.map(i=>i.key==='jamaah'?'Sholat Berjamaah — '+i.session:({'kitab-pagi':'Ngaji Kitab Pagi',albab:'Ngaji Kitab Metode Albab',alquran:"Ngaji Al-Qur’an",madrasiyah:'Madrasiyah'}[i.key]||i.key));}catch(e){return [];}}
function blinkAccepted(){if(!video)return;const old=video.style.boxShadow,oldBorder=video.style.border;video.style.border='4px solid #36e28b';video.style.boxShadow='0 0 0 8px rgba(54,226,139,.32),0 0 28px rgba(54,226,139,.9)';setTimeout(()=>{if(video){video.style.border=oldBorder;video.style.boxShadow=old}},220);}
function blinkRejected(){if(!video)return;const old=video.style.boxShadow,oldBorder=video.style.border;video.style.border='4px solid #ef4444';video.style.boxShadow='0 0 0 8px rgba(239,68,68,.28),0 0 26px rgba(239,68,68,.8)';setTimeout(()=>{if(video){video.style.border=oldBorder;video.style.boxShadow=old}},220);}
async function recognitionLoop(){
 if(!modal||busy)return;
 if(Date.now()<enrollPauseUntil){loopTimer=setTimeout(recognitionLoop,500);return;}
 try{
  const result=await detect();
  if(result&&descriptors.length){
   let best={nis:null,distance:Infinity};
   descriptors.forEach(({nis,descriptor})=>{
    if(!Array.isArray(descriptor)||descriptor.length!==128)return;
    const distance=window.faceapi.euclideanDistance(result.descriptor,new Float32Array(descriptor));
    if(distance<best.distance)best={nis,distance};
   });
   const msg=modal.querySelector('#faceMsg');
   if(best.nis!==null&&best.distance<.42){
    const nis=String(best.nis),activity=window.currentAttendanceActivity,name=studentName(nis);
    const now=Date.now();window.__faceScanCooldown=window.__faceScanCooldown||{};
    if(now-(window.__faceScanCooldown[nis]||0)>12000){
     window.__faceScanCooldown[nis]=now;blinkAccepted();
     msg.textContent='✓ Wajah diterima: '+(name?name+' · ':'')+'NIS '+nis;
     const queue=modal.querySelector('#faceQueue');
     setTimeout(()=>{
      if(!modal)return;
      let rowRef=null;
      if(queue){const row=document.createElement('div');row.textContent='⏳ '+(name?name+' · ':'')+'NIS '+nis+' · '+(activeActivityLabels().join(' | ')||activity||'kegiatan')+' · '+new Date().toLocaleTimeString();row.style.cssText='padding:8px;border-radius:8px;background:#203a46;margin:5px 0';queue.prepend(row);while(queue.children.length>8)queue.removeChild(queue.lastChild);rowRef=row;}
      if(typeof window.recordAttendanceScan==='function'){
       Promise.resolve(typeof window.__integratedFaceScan==='function'?window.__integratedFaceScan(nis):window.recordAttendanceScan(nis,activity,new Date().toISOString()))
       .then(()=>{if(rowRef)rowRef.textContent='✓ '+(name?name+' · ':'')+'NIS '+nis+' · '+(activeActivityLabels().join(' | ')||activity||'kegiatan')+' · diterima';})
       .catch(err=>{if(rowRef)rowRef.textContent='⚠ '+(name?name+' · ':'')+'NIS '+nis+' · gagal: '+String(err.message||err);});
      }else if(rowRef)rowRef.textContent='⚠ Fungsi pencatatan tidak tersedia';
     },60);
    }
   }else if(result){
    const now=Date.now();window.__faceUnmatchedNotice=window.__faceUnmatchedNotice||0;
    if(now-window.__faceUnmatchedNotice>2200){window.__faceUnmatchedNotice=now;blinkRejected();msg.textContent='✕ Wajah tidak cocok / belum terdaftar. Silakan daftarkan wajah atau gunakan KTS.';}
   }
  }
 }catch(e){if(modal){const m=modal.querySelector('#faceMsg');if(m)m.textContent='Pengenalan gagal: '+e.message;}}
 if(modal&&!busy)loopTimer=setTimeout(recognitionLoop,350);
}
document.addEventListener('click',e=>{if(e.target.closest('#startFaceAttendance')){e.preventDefault();open()}});
window.FaceAttendance={open,close,listRegistered:function(){return descriptors.map(x=>String(x.nis))}};
})();
