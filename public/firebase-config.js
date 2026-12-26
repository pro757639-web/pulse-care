// Firebase configuration for plusecare-c290e
export const firebaseConfig = {
  apiKey: "AIzaSyDgd5LeNf5tYhvCr_2fMnuUOMpZ4aBg7zs",
  authDomain: "plusecare-c290e.firebaseapp.com",
  databaseURL: "https://plusecare-c290e-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "plusecare-c290e",
  storageBucket: "plusecare-c290e.firebasestorage.app",
  messagingSenderId: "270642173666",
  appId: "1:270642173666:web:e733d01eb4c8003cdc70bb",
  measurementId: "G-1C37T1B47T"
};

export function isFirebaseConfigured() {
  return (
    firebaseConfig.apiKey &&
    !firebaseConfig.apiKey.startsWith("YOUR_") &&
    firebaseConfig.projectId &&
    !firebaseConfig.projectId.startsWith("YOUR_")
  );
}
