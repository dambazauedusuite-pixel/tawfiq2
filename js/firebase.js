import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import { getAuth, initializeAuth, indexedDBLocalPersistence, browserLocalPersistence as bLocal, browserSessionPersistence as bSession, inMemoryPersistence } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import {
  getFirestore, writeBatch, collection, getDocs, addDoc, doc, getDoc, setDoc, updateDoc, deleteDoc, query, where,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { demo, sandbox } from "./demo.js";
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
// Database calls. In demo mode they are answered by the private sandbox, never by the real database.
const real = { collection, getDocs, addDoc, doc, getDoc, setDoc, updateDoc, deleteDoc, query, where };
const wrap = Object.fromEntries(Object.keys(real).map((n) => [n, (...args) => (demo.on ? sandbox : real)[n](...args)]));
const {
  collection: dCollection, getDocs: dGetDocs, addDoc: dAddDoc, doc: dDoc, getDoc: dGetDoc,
  setDoc: dSetDoc, updateDoc: dUpdateDoc, deleteDoc: dDeleteDoc, query: dQuery, where: dWhere,
} = wrap;
export {
  dCollection as collection, dGetDocs as getDocs, dAddDoc as addDoc, dDoc as doc, dGetDoc as getDoc,
  dSetDoc as setDoc, dUpdateDoc as updateDoc, dDeleteDoc as deleteDoc, dQuery as query, dWhere as where,
};

// Student sign-in helpers (these always talk to the real database, never the demo sandbox)
export { createUserWithEmailAndPassword, updatePassword, reauthenticateWithCredential, EmailAuthProvider } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
export { writeBatch };
export const rawDb = real;
