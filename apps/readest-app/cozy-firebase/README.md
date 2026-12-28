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
  `NEXT_PUBLIC_MICROSOFT_CLIENT_ID` in the same workflow; while that is empty, as it is now,
  OneDrive is not offered and books kept there cannot be opened. The app sees only its
  own folder, `Apps/Cozy Reader`.
- With the two Worker secrets below, a drive is connected once per account, for every browser
  (`src/services/cozyDriveVault.ts`). The lasting access is kept encrypted in `driveGrants/{uid}`,
  which no rule opens; browsers get access for about an hour at a time, and none while the account
  is blocked. A drive whose secret is missing is connected per browser, as described above. Both
  need `https://<this site>/drive-callback` as a redirect URI:
  - `COZY_GOOGLE_CLIENT_SECRET`: of the web client in `NEXT_PUBLIC_COZY_GOOGLE_CLIENT_ID`.
  - `COZY_MICROSOFT_CLIENT_SECRET`: of the Microsoft app above. The redirect URI goes under its
    "Web" platform. The secret expires after two years at most; people connect again once when
    either secret is replaced.
- LinFamily can show Cozy Reader in its own frame (`src/services/cozyHost.ts`). Browsers keep that
  copy's storage apart from the direct site, so it signs in separately;
  Brave empties it when LinFamily is closed.
- Signing out of LinFamily also ends that copy's login: LinFamily loads `/clc-logout` in a hidden
  frame. The direct site's login stays, because LinFamily cannot reach it.
- Waiting screens use the shared `verse-wait.js` (`src/services/cozyVerseWait.ts`), loaded from its
  one source, so a change there shows here as well.
- LinFamily is trusted by default: the server adds it to `trustedSites` the first time someone comes
  from it. A Superuser can switch it off or delete it, and it is not added again. Every other site is
  refused until a Superuser adds it.
- Logins from trusted sites need the Worker secret `COZY_FIREBASE_SERVICE_ACCOUNT` (the whole JSON
  key of the Firebase Admin service account). Without it those logins are refused and people sign in
  with Google as usual. Never commit it.

Data: `users/{uid}` (email, name, role, active, sign-in times, drive) with the account's library in
`files`, `folders`, `trash` and `notes` below it, and reading plans in `plans`; `config/access` (`signInOpen`; sign-in is open when
the document is missing); `trustedSites` and its log `trustedSiteLog`; `siteEntries` (server only:
the last login used from each site, so none works twice); `driveGrants` (server only).

Test the rules, with Java 21, in an empty folder that holds a copy of this one:

```sh
echo '{"firestore":{"rules":"firestore.rules"}}' > firebase.json
npm i firebase-tools@14 firebase@11 @firebase/rules-unit-testing@4
npx firebase emulators:exec --project demo-cozy --only firestore "node --test rules.emulator.mjs"
```
