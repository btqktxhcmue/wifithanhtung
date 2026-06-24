
import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyANybOpxJnwNv1hc3sBJYafEwQa4XlBM3U",
  authDomain: "studio-3883174815-f96c1.firebaseapp.com",
  projectId: "studio-3883174815-f96c1",
  storageBucket: "studio-3883174815-f96c1.firebasestorage.app",
  messagingSenderId: "716960816765",
  appId: "1:716960816765:web:2bb4705e0d25d218f55b14"
};

let app: FirebaseApp;
let auth: Auth;
let db: Firestore;

function initializeFirebase(): { app: FirebaseApp; auth: Auth; db: Firestore } {
  if (getApps().length === 0) {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
  } else {
    app = getApps()[0];
    auth = getAuth(app);
    db = getFirestore(app);
  }
  return { app, auth, db };
}

export { firebaseConfig, initializeFirebase };
