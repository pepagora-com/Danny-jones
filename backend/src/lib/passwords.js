import crypto from 'node:crypto';
import { config } from '../config.js';
import { bad } from './errors.js';

const COMMON = new Set(
  ('password password1 password12 password123 passw0rd p@ssw0rd p@ssword 12345678 123456789 1234567890 87654321 qwerty123 qwertyuiop qwerty12 1q2w3e4r 1q2w3e4r5t ' +
    'abcd1234 abc12345 abcdefgh a1b2c3d4 iloveyou sunshine princess football baseball superman batman123 welcome1 welcome123 letmein1 admin123 admin1234 administrator ' +
    'changeme changeme1 secret123 trustno1 whatever computer internet india123 india1234 bharat123 krishna1 ganesh123 jaishreeram omsairam sairam123 cricket1 chennai1 chennai123 ' +
    'dannyjones dannyandjones danny1234 shoes123 test1234 testtest guest1234 default1 master123 monkey123 dragon123').split(' '),
);

/** Refuse passwords that attackers try first. */
export async function checkPassword(password, email, field = 'password') {
  const p = password.toLowerCase();
  const local = String(email || '').split('@')[0].toLowerCase();
  const no = (text) => {
    throw bad('Choose another password.', { [field]: text });
  };
  if (COMMON.has(p) || new Set(p).size < 4) no('This password is easy to guess');
  if (p === String(email || '').toLowerCase() || (local.length > 3 && p.replace(/\d+$/, '') === local)) no('Do not use your email as the password');
  if (config.checkLeaked && (await leaked(password))) no('This password is known from a data leak elsewhere');
}

/** Have I Been Pwned gets the first 5 signs of a hash, never the password. No answer means no objection. */
async function leaked(password) {
  const hash = crypto.createHash('sha1').update(password).digest('hex').toUpperCase();
  try {
    const res = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, { headers: { 'add-padding': 'true' }, signal: AbortSignal.timeout(2000) });
    if (!res.ok) return false;
    return (await res.text()).split('\n').some((l) => l.startsWith(hash.slice(5)) && Number(l.split(':')[1]) > 0);
  } catch {
    return false;
  }
}
