const firebaseConfig = {
  apiKey: "AIzaSyB_TQTFk5rkxz3R4g9BTHfhEBvMvoHe3mE",
  authDomain: "smpn2-ngamprah.firebaseapp.com",
  projectId: "smpn2-ngamprah",
  storageBucket: "smpn2-ngamprah.firebasestorage.app",
  messagingSenderId: "1066423159298",
  appId: "1:1066423159298:web:dd6a9a1cce067ad945b51b",
  measurementId: "G-36S3RE2CQ5"
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}
