import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
const SCRYPT_N = 32768, SCRYPT_R = 8, SCRYPT_P = 3;

// Explicit callback wrapper: Node's promisify(scrypt) TypeScript signature
// can exclude the overload with options (the 4th argument).
function scryptAsync(password: string, salt: Buffer, keyLength: number): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, keyLength,
      { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, maxmem: 64 * 1024 * 1024 },
      (error, derivedKey) => {
        if (error) reject(error);
        else resolve(derivedKey);
      });
  });
}
export function validPassword(password: unknown): password is string {
  return typeof password === 'string' && password.length >= 12 && password.length <= 128 && Buffer.byteLength(password) <= 512;
}
export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}
export async function hashPassword(password: string): Promise<string> {
  if (!validPassword(password)) throw new Error('Password must contain 12–128 characters.');
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 64);
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${key.toString('hex')}`;
}
export async function verifyPassword(password: string, stored: string|null): Promise<boolean> {
  if (typeof password !== 'string' || typeof stored!=='string' || Buffer.byteLength(password) > 512) return false;
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [,n,r,p,saltHex,keyHex] = parts;
  if (+n !== SCRYPT_N || +r !== SCRYPT_R || +p !== SCRYPT_P || !/^[0-9a-f]{32}$/.test(saltHex) || !/^[0-9a-f]{128}$/.test(keyHex)) return false;
  const salt=Buffer.from(saltHex,'hex'), expected=Buffer.from(keyHex,'hex');
  const actual=await scryptAsync(password,salt,expected.length);
  return timingSafeEqual(expected,actual);
}
