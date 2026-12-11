// -----------------------------------------------------------------------------
// AWS Cognito "SRP" login (USER_SRP_AUTH), written on node:crypto only: the
// integration has a single runtime dependency, the Gladys SDK.
//
// The password never leaves the container: SRP proves its knowledge with a
// signature computed from a session key. The steps follow the Amplify / pycognito
// clients, which is what the Rinnai app and Home Assistant use.
// -----------------------------------------------------------------------------

import { createHash, createHmac, randomBytes } from 'node:crypto';

// 3072-bit group of RFC 5054, the one Cognito uses.
const N_HEX =
  'FFFFFFFFFFFFFFFFC90FDAA22168C234C4C6628B80DC1CD129024E088A67CC74' +
  '020BBEA63B139B22514A08798E3404DDEF9519B3CD3A431B302B0A6DF25F1437' +
  '4FE1356D6D51C245E485B576625E7EC6F44C42E9A637ED6B0BFF5CB6F406B7ED' +
  'EE386BFB5A899FA5AE9F24117C4B1FE649286651ECE45B3DC2007CB8A163BF05' +
  '98DA48361C55D39A69163FA8FD24CF5F83655D23DCA3AD961C62F356208552BB' +
  '9ED529077096966D670C354E4ABC9804F1746C08CA18217C32905E462E36CE3B' +
  'E39E772C180E86039B2783A2EC07A28FB5C55DF06F4C52C9DE2BCBF695581718' +
  '3995497CEA956AE515D2261898FA051015728E5A8AAAC42DAD33170D04507A33' +
  'A85521ABDF1CBA64ECFB850458DBEF0A8AEA71575D060C7DB3970F85A6E1E4C7' +
  'ABF5AE8CDB0933D71E8C94E04A25619DCEE3D2261AD2EE6BF12FFA06D98A0864' +
  'D87602733EC86A64521F2B18177B200CBBE117577A615D6C770988C0BAD946E2' +
  '08E24FA074E5AB3143DB5BFCE0FD108E4B82D120A93AD2CAFFFFFFFFFFFFFFFF';

export const N = BigInt(`0x${N_HEX}`);
export const G = 2n;
const INFO_BITS = Buffer.from('Caldera Derived Key', 'utf8');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Hex of a big integer, even length, with a leading 00 when the top bit is set. */
export function padHex(value) {
  let hex = value.toString(16);
  if (hex.length % 2 === 1) {
    hex = `0${hex}`;
  } else if (/^[89a-f]/i.test(hex)) {
    hex = `00${hex}`;
  }
  return hex;
}

/** SHA-256 of a hex string (decoded to bytes), as a 64-char hex string. */
export function hashHex(hex) {
  return createHash('sha256').update(Buffer.from(hex, 'hex')).digest('hex');
}

function sha256Text(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

export function modPow(base, exponent, modulus) {
  let result = 1n;
  let b = ((base % modulus) + modulus) % modulus;
  let e = exponent;
  while (e > 0n) {
    if (e & 1n) {
      result = (result * b) % modulus;
    }
    b = (b * b) % modulus;
    e >>= 1n;
  }
  return result;
}

export const K = BigInt(`0x${hashHex(padHex(N) + padHex(G))}`);

/** HKDF-SHA256 (one block) as Cognito derives the signing key: 16 bytes. */
export function hkdf(ikm, salt) {
  const prk = createHmac('sha256', salt).update(ikm).digest();
  return createHmac('sha256', prk)
    .update(Buffer.concat([INFO_BITS, Buffer.from([1])]))
    .digest()
    .subarray(0, 16);
}

/** "Tue Dec 11 12:51:05 UTC 2026": the timestamp format Cognito expects. */
export function cognitoTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${DAYS[date.getUTCDay()]} ${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()} ` +
    `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())} ` +
    `UTC ${date.getUTCFullYear()}`
  );
}

/** First step: a random private value `a` and the public value A. */
export function createSrpSession(random = randomBytes) {
  const a = BigInt(`0x${random(128).toString('hex')}`) % N;
  const A = modPow(G, a, N);
  return { a, A };
}

/**
 * Answer the PASSWORD_VERIFIER challenge: the signature proving the password.
 * @param {object} p
 * @param {{ a: bigint, A: bigint }} p.session from createSrpSession
 * @param {string} p.poolId e.g. "us-east-1_AbCdEf"
 * @param {string} p.userId USER_ID_FOR_SRP of the challenge
 * @param {string} p.password
 * @param {string} p.saltHex SALT of the challenge
 * @param {string} p.srpBHex SRP_B of the challenge
 * @param {string} p.secretBlock SECRET_BLOCK of the challenge (base64)
 * @param {string} p.timestamp see cognitoTimestamp
 */
export function signChallenge({
  session,
  poolId,
  userId,
  password,
  saltHex,
  srpBHex,
  secretBlock,
  timestamp,
}) {
  const poolName = poolId.split('_')[1];
  const B = BigInt(`0x${srpBHex}`);
  if (B % N === 0n) {
    throw new Error('Invalid SRP_B received from the server');
  }
  const u = BigInt(`0x${hashHex(padHex(session.A) + padHex(B))}`);
  const x = BigInt(
    `0x${hashHex(padHex(BigInt(`0x${saltHex}`)) + sha256Text(`${poolName}${userId}:${password}`))}`,
  );
  const gx = modPow(G, x, N);
  const base = (((B - K * gx) % N) + N) % N;
  const S = modPow(base, session.a + u * x, N);
  const key = hkdf(Buffer.from(padHex(S), 'hex'), Buffer.from(padHex(u), 'hex'));
  const signature = createHmac('sha256', key)
    .update(
      Buffer.concat([
        Buffer.from(poolName, 'utf8'),
        Buffer.from(userId, 'utf8'),
        Buffer.from(secretBlock, 'base64'),
        Buffer.from(timestamp, 'utf8'),
      ]),
    )
    .digest('base64');
  return signature;
}
