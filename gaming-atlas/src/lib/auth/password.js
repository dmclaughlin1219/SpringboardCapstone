import bcrypt from 'bcryptjs';

// Cost 12 means 2^12 rounds: roughly a quarter second per hash, which is unnoticeable for
// a person logging in but makes guessing passwords from a stolen hash very slow. The test
// suite (NODE_ENV=test) uses the minimum cost so hundreds of hashes don't take minutes.
const BCRYPT_COST = process.env.NODE_ENV === 'test' ? 4 : 12;

export function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_COST);
}

// Accounts that must never log in (the demo accounts) store a value that isn't a bcrypt
// hash. Those fail through the same slow path as an unknown email, so timing doesn't
// single them out either.
export function verifyPassword(password, hash) {
  if (typeof hash !== 'string' || !hash.startsWith('$2')) return verifyAgainstDummy(password);
  return bcrypt.compare(password, hash);
}

// When a login names an email that doesn't exist, we still run one bcrypt comparison
// against this throwaway hash. Otherwise "no such user" would answer noticeably faster
// than "wrong password", and the timing would reveal which emails have accounts.
let dummyHash;
export async function verifyAgainstDummy(password) {
  dummyHash ??= await bcrypt.hash('not-a-real-password', BCRYPT_COST);
  await bcrypt.compare(password, dummyHash);
  return false;
}
