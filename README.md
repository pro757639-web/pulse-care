# PulseCare — GitHub + Firebase Edition

A ready-to-deploy **Firebase Hosting + Authentication + Cloud Firestore** web app (free Spark plan, no Python server required). Includes:
- Doctor & Patient registration and sign-in
- Doctor dashboard to add, edit, search, and remove patient records
- Real-time bedside **CALL DOCTOR NOW** emergency alerts (with live audio chime and Acknowledge / Resolve tracking)

> **Important:** Use fictional demo data only. For real patient data in India, you must comply with the **Digital Personal Data Protection (DPDP) Act, 2023**, restrict doctor registration via admin verification/custom claims, and run a security review.

## 1. Create a Firebase Project
1. Go to [console.firebase.google.com](https://console.firebase.google.com) and click **Add project**.
2. Open **Build → Authentication → Get started → Email/Password** and enable it.
3. Open **Build → Firestore Database → Create database**, choose a nearby region (e.g., `asia-south1` Mumbai), and start in **Production mode**.
4. Open **Project settings (gear icon) → Your apps → Web (`</>`)**, register the app, and copy the `firebaseConfig` object.

## 2. Add Your Firebase Config
1. Open `public/firebase-config.js` and paste your `firebaseConfig` values (replacing `YOUR_...`).
2. Open `.firebaserc` and replace `YOUR_FIREBASE_PROJECT_ID` with your actual Firebase Project ID.

## 3. Deploy with GitHub + Firebase
1. Push this folder to a new **GitHub** repository.
2. Install the Firebase CLI on your computer (requires Node.js):
   ```bash
   npm install -g firebase-tools
   firebase login
   ```
3. Run the first deploy from this folder:
   ```bash
   firebase deploy
   ```
   This publishes your website to `https://<your-project-id>.web.app` and applies `firestore.rules`.
4. *(Optional — auto-deploy from GitHub)* Run:
   ```bash
   firebase init hosting:github
   ```
   This connects your GitHub repo so every push to `main` automatically updates your live Firebase website.

## 4. Test the Live Website
1. Open your `.web.app` URL and register one **Doctor** account.
2. Open an incognito window (or your phone), register a **Patient** account, and click **CALL DOCTOR NOW**.
3. The alert appears immediately on the doctor's dashboard with an optional chime, where you can **Acknowledge** and **Resolve** it.
