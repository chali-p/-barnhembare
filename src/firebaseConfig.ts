import appletFirebaseConfig from '../firebase-applet-config.json';

/**
 * BARNHEM Firebase Configuration
 * แยกไฟล์ตั้งค่าไว้เพื่อให้เปลี่ยนโปรเจกต์ Firebase ใหม่ได้ทันที
 * โดยค่าเริ่มต้นจะดึงจาก firebase-applet-config.json ของโปรเจกต์นี้
 */
export interface BarnhemFirebaseConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  measurementId?: string;
}

export const firebaseConfig: BarnhemFirebaseConfig = {
  projectId: appletFirebaseConfig.projectId,
  appId: appletFirebaseConfig.appId,
  apiKey: appletFirebaseConfig.apiKey,
  authDomain: appletFirebaseConfig.authDomain,
  firestoreDatabaseId: appletFirebaseConfig.firestoreDatabaseId,
  storageBucket: appletFirebaseConfig.storageBucket,
  messagingSenderId: appletFirebaseConfig.messagingSenderId,
  measurementId: appletFirebaseConfig.measurementId,
};
