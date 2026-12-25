# Cozy Reader Firebase

Cozy Reader signs people in with Google through its own Firebase project.

- The public web config goes in `NEXT_PUBLIC_COZY_FIREBASE_CONFIG` (`.github/workflows/pilot-deploy.yml`).
- `firestore.rules` is published by hand in the Firebase Console. Replace `'SUPERUSER_EMAILS'` with
  the quoted, lowercase, comma-separated Superuser emails there. Do not commit them: this
  repository is public.
- A person added to that list after their first sign-in still has their old role. Delete their
  `users/{uid}` document in the console and have them sign in again.

Data: `users/{uid}` (email, name, role, active, sign-in times) and `config/access` (`signInOpen`;
sign-in is open when the document is missing).

Test the rules, with Java 21, in an empty folder that holds a copy of this one:

```sh
echo '{"firestore":{"rules":"firestore.rules"}}' > firebase.json
npm i firebase-tools@14 firebase@11 @firebase/rules-unit-testing@4
npx firebase emulators:exec --project demo-cozy --only firestore "node --test rules.emulator.mjs"
```
