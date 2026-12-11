import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import {
  G,
  K,
  N,
  cognitoTimestamp,
  createSrpSession,
  hashHex,
  hkdf,
  modPow,
  padHex,
  signChallenge,
} from '../src/rinnai/srp.js';

test('padHex keeps the value positive and the length even', () => {
  assert.equal(padHex(0x7fn), '7f');
  assert.equal(padHex(0x80n), '0080');
  assert.equal(padHex(0x123n), '0123');
});

test('cognitoTimestamp uses the format Cognito expects', () => {
  assert.equal(cognitoTimestamp(new Date('2026-12-04T09:05:03Z')), 'Fri Dec 4 09:05:03 UTC 2026');
});

test('the client signature is the one a Cognito server computes', () => {
  // Play the server: it knows the verifier v = g^x, picks b, answers B = kv + g^b,
  // and derives the same session key from A.
  const poolId = 'us-east-1_TestPool';
  const userId = 'user-uuid';
  const password = 'correct horse';
  const saltHex = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
  const secretBlock = Buffer.from('server secret block').toString('base64');
  const timestamp = 'Fri Dec 4 09:05:03 UTC 2026';
  const poolName = poolId.split('_')[1];

  const identity = createHash('sha256').update(`${poolName}${userId}:${password}`).digest('hex');
  const x = BigInt(`0x${hashHex(padHex(BigInt(`0x${saltHex}`)) + identity)}`);
  const v = modPow(G, x, N);
  const b = 0x1234567890abcdef1234567890abcdefn;
  const B = (K * v + modPow(G, b, N)) % N;

  const session = createSrpSession();
  const signature = signChallenge({
    session,
    poolId,
    userId,
    password,
    saltHex,
    srpBHex: B.toString(16),
    secretBlock,
    timestamp,
  });

  const u = BigInt(`0x${hashHex(padHex(session.A) + padHex(B))}`);
  const S = modPow((session.A * modPow(v, u, N)) % N, b, N);
  const key = hkdf(Buffer.from(padHex(S), 'hex'), Buffer.from(padHex(u), 'hex'));
  const expected = createHmac('sha256', key)
    .update(
      Buffer.concat([
        Buffer.from(poolName),
        Buffer.from(userId),
        Buffer.from(secretBlock, 'base64'),
        Buffer.from(timestamp),
      ]),
    )
    .digest('base64');
  assert.equal(signature, expected);
});

test('a wrong password does not produce the server signature', () => {
  const args = {
    poolId: 'us-east-1_TestPool',
    userId: 'u',
    saltHex: 'aabbccdd',
    srpBHex: modPow(G, 99n, N).toString(16),
    secretBlock: Buffer.from('x').toString('base64'),
    timestamp: 'Fri Dec 4 09:05:03 UTC 2026',
    session: createSrpSession(),
  };
  assert.notEqual(
    signChallenge({ ...args, password: 'one' }),
    signChallenge({ ...args, password: 'two' }),
  );
});

test('a null SRP_B is refused', () => {
  assert.throws(
    () =>
      signChallenge({
        poolId: 'us-east-1_P',
        userId: 'u',
        password: 'p',
        saltHex: 'aa',
        srpBHex: '0',
        secretBlock: '',
        timestamp: 't',
        session: createSrpSession(),
      }),
    /Invalid SRP_B/,
  );
});
