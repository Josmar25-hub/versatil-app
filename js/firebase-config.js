import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

export const appId = 'versatil-trade-app';

export const firebaseConfig = {
    apiKey: "AIzaSyDq53wI-1fmNUk8uQ86rmZysRYL2Ul8TGk",
    authDomain: "versatil-trade-app.firebaseapp.com",
    projectId: "versatil-trade-app",
    storageBucket: "versatil-trade-app.firebasestorage.app",
    messagingSenderId: "853767169314",
    appId: "1:853767169314:web:727f6a5e2795478647717b"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
