import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import { getAuth, initializeAuth, indexedDBLocalPersistence, browserLocalPersistence as bLocal, browserSessionPersistence as bSession, inMemoryPersistence } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { FIREBASE_CONFIG } from "./config.js";

export const app = initializeApp(FIREBASE_CONFIG);
// Falls back to session/in-memory storage when the browser blocks IndexedDB/localStorage (iframes, previews, private modes)
export const auth = (() => {
  try { return initializeAuth(app, { persistence: [indexedDBLocalPersistence, bLocal, bSession, inMemoryPersistence] }); }
  catch (e) { return getAuth(app); }
})();
export const db = getFirestore(app);

export {
  onAuthStateChanged, signOut, signInWithEmailAndPassword, sendPasswordResetEmail,
  setPersistence, browserLocalPersistence, browserSessionPersistence,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
export {
  collection, getDocs, addDoc, doc, getDoc, setDoc, updateDoc, deleteDoc, query, where,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
