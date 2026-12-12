/**
 * BARNHEM Firebase Configuration
 * เชื่อมต่อกับโปรเจกต์ Firebase จริง: barnhembare-line
 */
export interface BarnhemFirebaseConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  storageBucket?: string;
  messagingSenderId?: string;
  measurementId?: string;
  firestoreDatabaseId?: string;
}

export const firebaseConfig: BarnhemFirebaseConfig = {
  apiKey: 'AIzaSyApN3chc-80-QMziIausVnQHuEaXoTDcts',
  authDomain: 'barnhembare-line.firebaseapp.com',
  projectId: 'barnhembare-line',
  storageBucket: 'barnhembare-line.firebasestorage.app',
  messagingSenderId: '540831652490',
  appId: '1:540831652490:web:29c1161d842a521caa2b73',
  measurementId: 'G-0KNV89DFY5',
};
