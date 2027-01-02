// Server only. Encrypts what the server keeps for one account, with a key made from one of the
// Worker's secrets, so a copy of the database alone opens nothing.

/** What a sealed text belongs to. It only opens again with the same values. */
export type SealFor = { secret: string; purpose: string; name: string; uid: string };

const bytes = (text: string) => new TextEncoder().encode(text);

async function cipherKey({ secret, purpose, name }: SealFor) {
  const material = await crypto.subtle.importKey('raw', bytes(secret), 'HKDF', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: bytes(purpose), info: bytes(name) },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
/** Bound to its account, so an entry copied to another account does not open. */
const cipher = ({ uid, name }: SealFor, iv: Uint8Array<ArrayBuffer>) => ({
  name: 'AES-GCM',
  iv,
  additionalData: bytes(`${uid}:${name}`),
});

export async function sealText(target: SealFor, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    cipher(target, iv),
    await cipherKey(target),
    bytes(text),
  );
  return [iv, new Uint8Array(data)].map((part) => btoa(String.fromCharCode(...part))).join('.');
}

export async function unsealText(target: SealFor, sealed: string): Promise<string> {
  const [iv, data] = sealed
    .split('.')
    .map((part) => Uint8Array.from(atob(part), (char) => char.charCodeAt(0)));
  return new TextDecoder().decode(
    await crypto.subtle.decrypt(cipher(target, iv!), await cipherKey(target), data!),
  );
}
