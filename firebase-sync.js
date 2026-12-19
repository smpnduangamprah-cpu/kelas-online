// =========================================================
// FILE: firebase-sync.js (Real-Time + Notifikasi Status)
// =========================================================

const firebaseConfig = {
  apiKey: "AIzaSyB_TQTFk5rkxz3R4g9BTHfhEBvMvoHe3mE",
  authDomain: "smpn2-ngamprah.firebaseapp.com",
  projectId: "smpn2-ngamprah",
  storageBucket: "smpn2-ngamprah.firebasestorage.app",
  messagingSenderId: "1066423159298",
  appId: "1:1066423159298:web:dd6a9a1cce067ad945b51b",
  measurementId: "G-36S3RE2CQ5"
};

const SYNC_KEYS = [
  'dataSiswa',
  'dataGuru',
  'dataTugas',
  'dataResume',
  'dataAbsensi',
  'dataAbsensiHarian',
  'dataBreakoutRooms',
  'userPasswords'
];

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}
const db = firebase.firestore();

const originalSetItem = localStorage.setItem.bind(localStorage);

// Kirim ke Firebase setiap kali localStorage.setItem dipanggil
localStorage.setItem = function(key, value) {
  originalSetItem(key, value);
  if (SYNC_KEYS.includes(key)) {
    try {
      const parsedValue = JSON.parse(value);
      db.collection('smpn2_ngamprah').doc(key).set({
        data: parsedValue,
        updatedAt: new Date().toISOString()
      }).then(() => {
        console.log("✅ Berhasil terkirim:", key);
      }).catch(err => {
        alert("ERROR KIRIM FIREBASE (" + key + "): " + err.message);
      });
    } catch (e) {
      alert("ERROR FORMAT DATA (" + key + "): " + e.message);
    }
  }
};

// Tarik data Real-Time dari Firebase
db.collection('smpn2_ngamprah').onSnapshot(snapshot => {
  let adaPerubahan = false;
  snapshot.docChanges().forEach(change => {
    const key = change.doc.id;
    const cloudData = change.doc.data()?.data;
    if (SYNC_KEYS.includes(key) && cloudData !== undefined) {
      const cloudString = JSON.stringify(cloudData);
      const localString = localStorage.getItem(key);
      if (cloudString !== localString) {
        originalSetItem(key, cloudString);
        adaPerubahan = true;
      }
    }
  });

  if (adaPerubahan) {
    if (typeof renderTugas === 'function') {
      if (typeof dataTugas !== 'undefined') dataTugas = JSON.parse(localStorage.getItem('dataTugas')) || [];
      if (typeof muatDropdownFilter === 'function') muatDropdownFilter();
      renderTugas();
    } else if (typeof renderResume === 'function') {
      if (typeof dataResume !== 'undefined') dataResume = JSON.parse(localStorage.getItem('dataResume')) || [];
      if (typeof renderRooms === 'function') renderRooms();
      renderResume();
    } else if (typeof renderGuru === 'function') {
      if (typeof dataGuru !== 'undefined') dataGuru = JSON.parse(localStorage.getItem('dataGuru')) || [];
      renderGuru();
    } else if (typeof renderSiswa === 'function') {
      if (typeof dataSiswa !== 'undefined') dataSiswa = JSON.parse(localStorage.getItem('dataSiswa')) || [];
      renderSiswa();
    } else if (typeof muatDashboard === 'function') {
      muatDashboard();
    } else if (typeof renderTabel === 'function') {
      renderTabel();
    }
  }
}, err => {
  alert("ERROR BACA FIREBASE: " + err.message);
});
