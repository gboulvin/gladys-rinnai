import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RinnaiClient, RinnaiError, SHADOW_URL } from '../src/rinnai/client.js';
import { G, K, N, modPow } from '../src/rinnai/srp.js';

// A fake Cognito + Rinnai cloud behind `fetch`: records the requests.
function createFakeCloud({ failLogin = false, userDevices = [{ id: 'd1' }] } = {}) {
  const requests = [];
  let tokenCount = 0;
  const json = (body, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const fetch = async (url, init) => {
    const body = init.body ? JSON.parse(init.body) : undefined;
    requests.push({ url, init, body });
    if (url.includes('cognito-idp')) {
      const target = init.headers['X-Amz-Target'];
      if (target.endsWith('.InitiateAuth') && body.AuthFlow === 'USER_SRP_AUTH') {
        const B = (K * modPow(G, 5n, N) + modPow(G, 7n, N)) % N;
        return json({
          ChallengeName: 'PASSWORD_VERIFIER',
          ChallengeParameters: {
            USER_ID_FOR_SRP: 'uuid-1',
            SALT: 'aabbccdd',
            SRP_B: B.toString(16),
            SECRET_BLOCK: Buffer.from('block').toString('base64'),
          },
        });
      }
      if (target.endsWith('.RespondToAuthChallenge')) {
        if (failLogin) {
          return json({ message: 'Incorrect username or password.' }, 400);
        }
        tokenCount += 1;
        return json({
          AuthenticationResult: {
            IdToken: `id-${tokenCount}`,
            RefreshToken: 'refresh',
            ExpiresIn: 3600,
          },
        });
      }
      if (body.AuthFlow === 'REFRESH_TOKEN_AUTH') {
        tokenCount += 1;
        return json({ AuthenticationResult: { IdToken: `id-${tokenCount}`, ExpiresIn: 3600 } });
      }
    }
    if (url.includes('appsync-api')) {
      if (body.query.includes('getUserByEmail')) {
        return json({ data: { getUserByEmail: { items: [{ devices: { items: userDevices } }] } } });
      }
      return json({ data: { getDevice: { id: body.variables.id, shadow: {}, info: {} } } });
    }
    if (url.startsWith(SHADOW_URL)) {
      return new Response('success', { status: 200 });
    }
    throw new Error(`unexpected request ${url}`);
  };
  return { fetch, requests };
}

const credentials = { email: 'me@example.com', password: 'hunter2' };

test('login, then the devices of the account are listed with the id token', async () => {
  const cloud = createFakeCloud();
  const client = new RinnaiClient(credentials, { fetch: cloud.fetch });
  assert.deepEqual(await client.listDevices(), [{ id: 'd1' }]);
  const graphql = cloud.requests.find((r) => r.url.includes('appsync-api'));
  assert.equal(graphql.init.headers.Authorization, 'Bearer id-1');
  assert.equal(graphql.body.variables.email, 'me@example.com');
});

test('the password is never sent to the cloud', async () => {
  const cloud = createFakeCloud();
  await new RinnaiClient(credentials, { fetch: cloud.fetch }).listDevices();
  for (const request of cloud.requests) {
    assert.ok(!JSON.stringify(request).includes('hunter2'), 'no clear password on the wire');
  }
});

test('the token is reused, then renewed with the refresh token', async () => {
  let time = 0;
  const cloud = createFakeCloud();
  const client = new RinnaiClient(credentials, { fetch: cloud.fetch, now: () => time });
  await client.listDevices();
  await client.getDevice('d1');
  assert.equal(cloud.requests.filter((r) => r.url.includes('cognito')).length, 2, 'one login only');
  time += 3_600_000;
  await client.getDevice('d1');
  const last = cloud.requests.filter((r) => r.url.includes('appsync-api')).at(-1);
  assert.equal(last.init.headers.Authorization, 'Bearer id-2');
  assert.equal(cloud.requests.filter((r) => r.body?.AuthFlow === 'REFRESH_TOKEN_AUTH').length, 1);
});

test('a refused login throws a RinnaiError without echoing the answer', async () => {
  const cloud = createFakeCloud({ failLogin: true });
  const client = new RinnaiClient(credentials, { fetch: cloud.fetch });
  await assert.rejects(client.listDevices(), (err) => {
    assert.ok(err instanceof RinnaiError);
    assert.equal(err.status, 400);
    assert.ok(!err.message.includes('Incorrect'));
    return true;
  });
});

test('setShadow patches the thing shadow with the settings', async () => {
  const cloud = createFakeCloud();
  const client = new RinnaiClient(credentials, { fetch: cloud.fetch });
  await client.setShadow('thing/1', { set_operation_enabled: true });
  const patch = cloud.requests.find((r) => r.init.method === 'PATCH');
  assert.equal(patch.url, `${SHADOW_URL}/thing%2F1/shadow`);
  assert.deepEqual(patch.body, { set_operation_enabled: true });
});

test('GraphQL errors are reported', async () => {
  const cloud = createFakeCloud();
  const failing = async (url, init) =>
    url.includes('appsync-api')
      ? new Response(JSON.stringify({ errors: [{ message: 'boom' }] }), { status: 200 })
      : cloud.fetch(url, init);
  const client = new RinnaiClient(credentials, { fetch: failing });
  await assert.rejects(client.listDevices(), /boom/);
});
