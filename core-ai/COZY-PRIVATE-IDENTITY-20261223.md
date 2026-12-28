# Cozy Reader — private identity and storage
Status: draft. Owner requested Google-only sign-in, LF sign-in inheritance,
one logical identity for the three Owner accounts, and no Readest Cloud sync.

Authority: DX04L/core-AI profiles/owner/CORE.PROFILE.OWNER-IDENTITY.000034.md and development/guidelines/06-auth.md.
Use the authorized build-time Identity Engine projection; do not duplicate
or expand the owner allowlist in browser code. Preserve individual Firebase
UIDs for authentication and audit. Use the canonical person ID for Cozy
data, not an email, a browser role, or a caller-supplied person ID.

## Delivery sequence
1. Isolate the guest pilot from upstream account services. Do not send tokens,
   reading data or personal identifiers to Readest endpoints. Ignore stale
   credentials and runtime configuration for upstream account transports.
   Keep local books and reading data; show an honest unavailable sign-in state
   until the trusted service is configured.
2. Reuse LF Firebase Google authentication. When launched by LF, exchange the
   current verified login for a dedicated Cozy session using a trusted backend
   and a short-lived, single-use, audience-bound handoff. No bearer tokens in
   URLs, no client-provided identity, no implicit permission inheritance.
   Standalone entry uses Google directly, and independently resolves Cozy
   access. Validate signature, issuer, audience, expiration, Google provider,
   verified identity and service authorization. Logout/account changes must
   invalidate the corresponding Cozy session.
3. Use a Cozy-only persistence namespace with the canonical person ID resolved
   by the backend. Prefer the existing LF Firebase project / Firestore and
   Firebase Storage; alternative private R2 requires capacity/billing review.
   Do not share LF data paths or reuse Quick Drop's temporary storage. Storage
   and security rules must be deployed and tested separately; the current
   isolated Worker has no storage bindings or real account backend.
4. Adapt generic EPUB book metadata, files, progress, highlight/note/bookmark
   records and applicable settings to the private service with offline replay
   and conflicts handled by the existing record/replica model. Do not couple
   the adapter to Bible-only functions. Bible inherits the same session and
   shared reading features. Never silently reconnect Readest services.

## Acceptance
- Google is the only login option; unauthorized/invalid/expired/replayed and
  unrelated-site handoff attempts fail closed.
- All three verified owner accounts resolve to the same Cozy person and see
  the same library, reading state and annotations across devices; ordinary
  accounts cannot access that data. Test both LF launch and standalone entry.
- LF logout/identity switch is respected; app session is never an LF superuser
  credential. Direct Google login must work on mobile and desktop.
- No outbound Readest account/sync requests or credential restoration, even
  with stale enabled flags or cached runtime configuration.
- Preserve existing local data and EPUB reading functions. Bible comparison
  and verse selection remain separate from the auth/storage change.
- Verify real Firebase authorized domains, deployed rules, isolated storage and
  end-to-end synchronization before enabling sign-in or claiming production ready.

The current privacy-isolation patch is not a complete auth implementation.
Do not merge/deploy as a completed login feature. The storage decision and
production configuration must be confirmed before the remaining work.

## 2026-12-23 auth broker implementation (gated)
LF PR #310 added a feature-disabled Pages API and Google broker, plus
candidate Firestore rules fragment and setup instructions in
LinFamily/cozy-auth/README.md. The reader uses a separate opaque scoped
session and a one-time PKCE-bound handoff; LF launcher passes only an entry
hint. There is no Readest token or Firebase token in the reader's auth context.
Session duration is at most 29 minutes, without auto-refresh. LF homepage
logout/switch/force logout attempts revoke the entry; disconnected logout
may leave a session valid until expiry. Other logout routes need validation.
The reader-side build flag NEXT_PUBLIC_COZY_LF_AUTH_ENABLED is unset by
default. Live rules, the exact three verified Firebase UID bindings and
an LF encrypted secret must be configured and independently validated.
This stage does not add the private file/replica storage adapter. Do not
enable login as a complete cross-device reader service until storage
is implemented and tested, including guest data migration and isolation.

## 2026-12-25 Cozy Reader's own Firebase (owner decision, replaces the LF broker)
Cozy Reader will become an independent product, so it no longer uses LF for
sign-in, permissions or administration. The two sections above that describe
LF handoff and storage are history; the LF broker client is removed here.
- Google sign-in uses Cozy Reader's own Firebase project, for any verified
  Google account. One Firebase UID is one person.
- `apps/readest-app/cozy-firebase/firestore.rules` holds all permissions.
  Superuser emails are filled in only when publishing: this repo is public.
- Administration is `/admin` in this app, with the shared Core AI admin UI.
- Every account has its own data, the Owner's three accounts included (owner
  decision 2026-12-25; replaces the shared library). All three are Superusers.
  - Progress, notes, covers and the book list: Firestore, `users/{uid}/...`.
  - Book files, and one readable notes document per book: the account's own
    Google Drive (`drive.file`, only files this app made). The notes document
    is a copy; the originals are in Firestore. OneDrive is planned: add a kind
    in `services/sync/providers/cozy/cozyDrive.ts`.
  - Google gives a web page about one hour of Drive access. Until it is
    connected again, files wait; progress and notes keep syncing.
  - In one browser, `services/cozyProfile.ts` keeps accounts apart.
- Login from a trusted site: `services/cozyEntry.ts` checks the site's Firebase
  ID token on our server and creates our own login for the same Google user.
  Sites are listed in `/admin`, Superusers only, none by default. Switching a
  site off ends the logins that came from it.
