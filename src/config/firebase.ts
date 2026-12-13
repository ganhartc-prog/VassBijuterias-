import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

let connectionTested = false;

export async function testFirestoreConnection(): Promise<{
  connected: boolean;
  errorMessage?: string;
}> {
  if (connectionTested) {
    return { connected: true };
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    connectionTested = true;
    return { connected: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('the client is offline')) {
      console.error('Verifique a configuração do Firebase — cliente offline.');
      return { connected: false, errorMessage: 'Cliente Firestore offline.' };
    }
    // Permission error on test/connection still confirms network reachability to Firestore
    connectionTested = true;
    return { connected: true };
  }
}

export { firebaseConfig };
