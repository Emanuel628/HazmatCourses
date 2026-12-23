import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const options = Object.freeze({ N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 });
const prefix = 'scrypt-v1';
const validInput = value => typeof value === 'string' && Buffer.byteLength(value, 'utf8') <= 1024;
export function validNewPassword(value) {
  return validInput(value) && [...value].length >= 15;
}
export async function hashPassword(password) {
  if (!validNewPassword(password)) throw new TypeError('Password must contain at least 15 characters and at most 1024 UTF-8 bytes.');
  const salt = randomBytes(16);
  const hash = await derive(password, salt, 32, options);
  return [prefix, salt.toString('hex'), hash.toString('hex')].join('$');
}
export async function verifyPassword(password, encoded) {
  if (!validInput(password) || typeof encoded !== 'string') return false;
  const match = /^scrypt-v1\$([a-f0-9]{32})\$([a-f0-9]{64})$/.exec(encoded);
  if (!match || match[0] !== encoded) return false;
  const expected = Buffer.from(match[2], 'hex');
  const actual = await derive(password, Buffer.from(match[1], 'hex'), expected.length, options);
  return timingSafeEqual(actual, expected);
}
