// =========================================================
// FILE: firebase-sync.js
// Penghubung Otomatis Aplikasi SMPN 2 Ngamprah ke Firebase
// =========================================================

// Konfigurasi Firebase SMPN 2 Ngamprah
const firebaseConfig = {
  apiKey: "AIzaSyB_TQTFk5rkxz3R4g9BTHfhEBvMvoHe3mE",
  authDomain: "smpn2-ngamprah.firebaseapp.com",
  projectId: "smpn2-ngamprah",
  storageBucket: "smpn2-ngamprah.firebasestorage.app",
  messagingSenderId: "1066423159298",
  appId: "1:1066423159298:web:dd6a9a1cce067ad945b51b",
  measurementId: "G-36S3RE2CQ5"
};

// Daftar data (key localStorage) yang disinkronkan ke Cloud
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

// Inisialisasi Firebase Compat
if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}
const db = firebase.firestore();

// Simpan fungsi asli localStorage.setItem
const originalSetItem = localStorage.setItem.bind(localStorage);

// Setiap kali ada perubahan data di web, otomatis kirim ke Firebase
localStorage.setItem = function(key, value) {
  originalSetItem(key, value); // Tetap simpan lokal agar cepat
  if (SYNC_KEYS.includes(key)) {
    try {
      const parsedValue = JSON.parse(value);
      db.collection('smpn2_ngamprah').doc(key).set({
        data: parsedValue,
        updatedAt: new Date().toISOString()
      }).catch(err => console.error("Gagal kirim ke Firebase:", err));
    } catch (e) {
      console.error("Format JSON tidak valid:", key);
    }
  }
};

// Tarik data terbaru dari Firebase secara Real-Time saat halaman dibuka
async function tarikDataAwalFirebase() {
  let adaPerubahan = false;
  try {
    const snapshot = await db.collection('smpn2_ngamprah').get();
    snapshot.forEach(doc => {
      const key = doc.id;
      const cloudData = doc.data()?.data;
      if (SYNC_KEYS.includes(key) && cloudData !== undefined) {
        const cloudString = JSON.stringify(cloudData);
        const localString = localStorage.getItem(key);
        if (cloudString !== localString) {
          originalSetItem(key, cloudString);
          adaPerubahan = true;
        }
      }
    });

    // Jika ada data baru dari Firebase, muat ulang tampilan 1x agar langsung sinkron
    if (adaPerubahan && !sessionStorage.getItem('fb_synced_once')) {
      sessionStorage.setItem('fb_synced_once', 'true');
      window.location.reload();
    }
  } catch (err) {
    console.warn("Firebase belum siap atau offline:", err);
  }
}

tarikDataAwalFirebase();