# Cozy Reader Firebase

Cozy Reader signs people in with Google through its own Firebase project.

- The public web config goes in `NEXT_PUBLIC_COZY_FIREBASE_CONFIG` (`.github/workflows/pilot-deploy.yml`).
- `firestore.rules` is published by hand in the Firebase Console. Replace `'SUPERUSER_EMAILS'` with
  the quoted, lowercase, comma-separated Superuser emails there. Do not commit them: this
  repository is public.
- A person added to that list after their first sign-in still has their old role. Delete their
  `users/{uid}` document in the console and have them sign in again.

- The Drive button uses the same Google login, so it needs only the Google Drive API enabled in the
  Google Cloud project behind Firebase, and the `drive.file` scope on its consent screen.
- The OneDrive button needs an app registration of its own in Microsoft Entra: any organization and
  personal accounts, with `https://<this site>/onedrive-callback` as a single-page application
  redirect URI and no client secret. Its public Application (client) ID goes in
  `NEXT_PUBLIC_MICROSOFT_CLIENT_ID` in the same workflow; while that is empty, OneDrive is shown as
  coming soon. The app sees only its own folder, `Apps/Cozy Reader`.
- LinFamily can show Cozy Reader in its own frame (`src/services/cozyHost.ts`). Browsers keep that
  copy's storage apart from the direct site, so it signs in and connects its drive separately;
  Brave empties it when LinFamily is closed.
- Signing out of LinFamily also ends that copy's login: LinFamily loads `/clc-logout` in a hidden
  frame. The direct site's login stays, because LinFamily cannot reach it.
- Waiting screens use the shared `verse-wait.js` (`src/services/cozyVerseWait.ts`), loaded from its
  one source, so a change there shows here as well.
- Logins from trusted sites need the Worker secret `COZY_FIREBASE_SERVICE_ACCOUNT` (the whole JSON
  key of the Firebase Admin service account). Without it those logins are refused and people sign in
  with Google as usual. Never commit it.

Data: `users/{uid}` (email, name, role, active, sign-in times, drive) with the account's library in
`files`, `folders`, `trash` and `notes` below it; `config/access` (`signInOpen`; sign-in is open when
the document is missing); `trustedSites` and its log `trustedSiteLog`; `siteEntries` (server only:
the last login used from each site, so none works twice).

Test the rules, with Java 21, in an empty folder that holds a copy of this one:

```sh
echo '{"firestore":{"rules":"firestore.rules"}}' > firebase.json
npm i firebase-tools@14 firebase@11 @firebase/rules-unit-testing@4
npx firebase emulators:exec --project demo-cozy --only firestore "node --test rules.emulator.mjs"
```
