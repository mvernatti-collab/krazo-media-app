// ---------------------------------------------------------------
// PASTE YOUR FIREBASE CONFIG BELOW.
// Get this from: Firebase Console → Project Settings → General →
// "Your apps" → Web app → SDK setup and configuration → Config.
//
// Note: unlike most API keys, this one is safe to commit/publish —
// it just identifies your project. Real protection comes from your
// Firestore rules (see firestore.rules), not from hiding this file.
// ---------------------------------------------------------------
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth, GoogleAuthProvider } from "firebase/auth";

import { firebaseConfig } from "./firebaseConfig";

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

// School Google sign-in. "hd" asks Google to show ozarktigers.org accounts first;
// the app still checks the email against the people lists before letting anyone in.
export const SCHOOL_DOMAIN = "ozarktigers.org";
export const auth = getAuth(app);
export const google = new GoogleAuthProvider();
google.setCustomParameters({ hd: SCHOOL_DOMAIN, prompt: "select_account" });
