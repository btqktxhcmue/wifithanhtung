'use client';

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

function initializeFirebase(): { app: FirebaseApp; auth: Auth; db: Firestore } {
  const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
  const auth = getAuth(app);
  const db = getFirestore(app);
  return { app, auth, db };
}

export { firebaseConfig, initializeFirebase };
