import { initializeApp } from "firebase/app";
import { getAuth, connectAuthEmulator } from "firebase/auth";
import {
  missingFirebaseVariables,
  resolveFirebaseWebConfig,
  usesFirebaseEmulators,
} from "./firebase-config";
import type { FirebaseWebConfig } from "./firebase-config";

// Firebase hanya mengurus akun. Semua data usaha lewat API backend (data/client.ts).
declare const __SOLEKASIR_FIREBASE_CONFIG__: FirebaseWebConfig;
const env = import.meta.env;
const config =
  typeof __SOLEKASIR_FIREBASE_CONFIG__ !== "undefined"
    ? __SOLEKASIR_FIREBASE_CONFIG__
    : resolveFirebaseWebConfig(env);
export const emulator = usesFirebaseEmulators(env);
export const configured =
  emulator || missingFirebaseVariables(config).length === 0;
const app = initializeApp({
  apiKey: config.apiKey || "demo-key",
  authDomain: config.authDomain || "demo-solekasir.firebaseapp.com",
  projectId: config.projectId || "demo-solekasir",
  appId: config.appId || "demo-app",
});
export const auth = getAuth(app);
auth.languageCode = "id";
if (emulator)
  connectAuthEmulator(
    auth,
    `http://${env.VITE_EMULATOR_HOST || "127.0.0.1"}:9099`,
    { disableWarnings: true },
  );
