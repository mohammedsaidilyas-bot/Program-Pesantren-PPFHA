/**
 * FaceEnrollmentRouter.gs
 * Handler khusus wajah dengan nama unik, tidak menggunakan doGet/doPost standar.
 * Modul ini aman ditambahkan tanpa mengganti handler utama.
 *
 * Catatan: agar aktif sebagai Web App, doGet/doPost utama harus mendelegasikan
 * action wajah ke doGetFaceEnrollment_(e) / doPostFaceEnrollment_(e).
 */
function doPostFaceEnrollment_(e, bodyOverride) {
  try {
    var body = bodyOverride || faceEnrollmentParseBody_(e);
    var action = String(body.action || '').toLowerCase();
    if (['facelist','faceenroll','facedelete'].indexOf(action) < 0) {
      return faceEnrollmentOutput_({ok:false,error:'Action wajah tidak dikenal: '+action});
    }
    var key = PropertiesService.getScriptProperties().getProperty('FACE_API_KEY');
    if (!key || !body.apiKey || !faceEnrollmentConstantTime_(String(body.apiKey), String(key))) {
      return faceEnrollmentOutput_({ok:false,error:'Akses wajah ditolak: API key tidak valid.'});
    }
    var data = body.data || body;
    if (action === 'facelist') return faceEnrollmentOutput_({ok:true,data:faceDbConnectorList_()});
    if (action === 'faceenroll') return faceEnrollmentOutput_(faceDbConnectorSave_(data));
    if (action === 'facedelete') return faceEnrollmentOutput_(faceDbConnectorDelete_(data.nis || body.nis));
    return faceEnrollmentOutput_({ok:false,error:'Action wajah tidak dikenal.'});
  } catch (err) {
    return faceEnrollmentOutput_({ok:false,error:String(err && err.message || err)});
  }
}

function doGetFaceEnrollment_(e) {
  try {
    var p = (e && e.parameter) || {};
    var action = String(p.action || '').toLowerCase();
    if (action === 'health') return faceEnrollmentOutput_({ok:true,module:'FaceEnrollmentRouter',message:'Handler wajah aktif'});
    if (action !== 'facelist') return faceEnrollmentOutput_({ok:false,error:'Action GET wajah tidak dikenal.'});
    var key = String(p.apiKey || p.key || '');
    var saved = PropertiesService.getScriptProperties().getProperty('FACE_API_KEY');
    if (!saved || !key || !faceEnrollmentConstantTime_(key, String(saved))) return faceEnrollmentOutput_({ok:false,error:'Akses wajah ditolak.'});
    return faceEnrollmentOutput_({ok:true,data:faceDbConnectorList_()});
  } catch (err) {
    return faceEnrollmentOutput_({ok:false,error:String(err && err.message || err)});
  }
}

function faceEnrollmentParseBody_(e) {
  var raw = e && e.postData && e.postData.contents;
  if (!raw) return {};
  return JSON.parse(raw);
}
function faceEnrollmentOutput_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function faceEnrollmentConstantTime_(a,b) {
  a=String(a||''); b=String(b||'');
  var diff=a.length^b.length, n=Math.max(a.length,b.length);
  for(var i=0;i<n;i++) diff|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);
  return diff===0;
}
