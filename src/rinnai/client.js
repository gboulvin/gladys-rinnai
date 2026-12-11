// -----------------------------------------------------------------------------
// Client of the Rinnai cloud (the one behind the Rinnai Control-R app).
//
// There is no local API: the Wi-Fi module only talks to Rinnai's servers, so
// the integration does the same as the Home Assistant one (aiorinnai):
//   1. log in to AWS Cognito (SRP) with the account e-mail and password;
//   2. read the account and its devices through the AppSync GraphQL API;
//   3. send commands by patching the device "shadow" through the REST API.
//
// The endpoints and keys below are the PUBLIC ones embedded in the Rinnai app
// (same as aiorinnai). `fetch` is injectable: the tests never use the network.
// Tokens stay in memory, nothing is written to disk and nothing is logged.
// -----------------------------------------------------------------------------

import { createSrpSession, signChallenge, cognitoTimestamp } from './srp.js';

export const POOL_ID = 'us-east-1_OcwpRQbMM';
export const CLIENT_ID = '5ghq3i6k4p9s7dfu34ckmec91';
export const COGNITO_URL = 'https://cognito-idp.us-east-1.amazonaws.com/';
export const GRAPHQL_URL =
  'https://s34ox7kri5dsvdr43bfgp6qh6i.appsync-api.us-east-1.amazonaws.com/graphql';
export const SHADOW_URL = 'https://698suy4zs3.execute-api.us-east-1.amazonaws.com/Prod/thing';
const API_KEY = 'da2-dm2g4rqvjbaoxcpo4eccs3k5he';

const REQUEST_TIMEOUT_MS = 20_000;
// Renew a little before the token expires.
const TOKEN_MARGIN_MS = 60_000;

const SHADOW_FIELDS = `
  heater_serial_number ayla_dsn model set_priority_status set_recirculation_enabled
  set_domestic_temperature set_operation_enabled priority_status recirculation_enabled
  recirculation_duration lock_enabled operation_enabled recirculation_not_configured
  maximum_domestic_temperature minimum_domestic_temperature module_firmware_version
`;
const INFO_FIELDS = `
  serial_id name domestic_combustion domestic_temperature error_code warning_code
  recirculation_capable firmware_version
`;
const DEVICE_FIELDS = `id thing_name device_name model firmware dsn
  shadow { ${SHADOW_FIELDS} } info { ${INFO_FIELDS} }`;

const USER_QUERY = `query GetUserByEmail($email: String) {
  getUserByEmail(email: $email) { items { id email devices { items { ${DEVICE_FIELDS} } } } }
}`;
const DEVICE_QUERY = `query GetDevice($id: ID!) { getDevice(id: $id) { ${DEVICE_FIELDS} } }`;

export class RinnaiError extends Error {
  constructor(message, { status } = {}) {
    super(message);
    this.name = 'RinnaiError';
    this.status = status;
  }
}

export class RinnaiClient {
  /**
   * @param {{ email: string, password: string }} credentials
   * @param {{ fetch?: typeof fetch, now?: () => number }} [options]
   */
  constructor({ email, password }, { fetch: fetchImpl = globalThis.fetch, now = Date.now } = {}) {
    this.email = email;
    this.password = password;
    this.fetch = fetchImpl;
    this.now = now;
    this.tokens = null;
  }

  async #request(url, init) {
    const response = await this.fetch(url, {
      ...init,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const text = await response.text();
    if (!response.ok) {
      // Never put the body in the message: it can echo credentials.
      throw new RinnaiError(`Rinnai cloud answered HTTP ${response.status}`, {
        status: response.status,
      });
    }
    if (text === '') {
      return null;
    }
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  #cognito(target, body) {
    return this.#request(COGNITO_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-amz-json-1.1',
        'X-Amz-Target': `AWSCognitoIdentityProviderService.${target}`,
      },
      body: JSON.stringify({ ClientId: CLIENT_ID, ...body }),
    });
  }

  #storeTokens(result, previousRefreshToken) {
    this.tokens = {
      idToken: result.IdToken,
      refreshToken: result.RefreshToken ?? previousRefreshToken,
      expiresAt: this.now() + (result.ExpiresIn ?? 3600) * 1000,
    };
  }

  /** Full SRP login. Throws a RinnaiError when the account is refused. */
  async login() {
    const session = createSrpSession();
    const challenge = await this.#cognito('InitiateAuth', {
      AuthFlow: 'USER_SRP_AUTH',
      AuthParameters: { USERNAME: this.email, SRP_A: session.A.toString(16) },
    });
    if (challenge?.ChallengeName !== 'PASSWORD_VERIFIER') {
      throw new RinnaiError('Unexpected login challenge from the Rinnai cloud');
    }
    const p = challenge.ChallengeParameters;
    const timestamp = cognitoTimestamp(new Date(this.now()));
    const signature = signChallenge({
      session,
      poolId: POOL_ID,
      userId: p.USER_ID_FOR_SRP,
      password: this.password,
      saltHex: p.SALT,
      srpBHex: p.SRP_B,
      secretBlock: p.SECRET_BLOCK,
      timestamp,
    });
    const answer = await this.#cognito('RespondToAuthChallenge', {
      ChallengeName: 'PASSWORD_VERIFIER',
      ChallengeResponses: {
        USERNAME: p.USER_ID_FOR_SRP,
        PASSWORD_CLAIM_SECRET_BLOCK: p.SECRET_BLOCK,
        TIMESTAMP: timestamp,
        PASSWORD_CLAIM_SIGNATURE: signature,
      },
    });
    if (!answer?.AuthenticationResult?.IdToken) {
      throw new RinnaiError('Login refused by the Rinnai cloud');
    }
    this.#storeTokens(answer.AuthenticationResult);
  }

  async #refresh() {
    const answer = await this.#cognito('InitiateAuth', {
      AuthFlow: 'REFRESH_TOKEN_AUTH',
      AuthParameters: { REFRESH_TOKEN: this.tokens.refreshToken },
    });
    if (!answer?.AuthenticationResult?.IdToken) {
      throw new RinnaiError('Token renewal refused by the Rinnai cloud');
    }
    this.#storeTokens(answer.AuthenticationResult, this.tokens.refreshToken);
  }

  /** A valid id token: renewed, or logged in again when renewal fails. */
  async #token() {
    if (this.tokens && this.now() < this.tokens.expiresAt - TOKEN_MARGIN_MS) {
      return this.tokens.idToken;
    }
    if (this.tokens?.refreshToken) {
      try {
        await this.#refresh();
        return this.tokens.idToken;
      } catch {
        this.tokens = null;
      }
    }
    await this.login();
    return this.tokens.idToken;
  }

  async #graphql(query, variables) {
    const answer = await this.#request(GRAPHQL_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': API_KEY,
        'x-amz-user-agent': 'aws-amplify/3.4.3 react-native',
        Authorization: `Bearer ${await this.#token()}`,
      },
      body: JSON.stringify({ query, variables }),
    });
    if (answer?.errors?.length) {
      throw new RinnaiError(
        `Rinnai cloud query failed: ${answer.errors.map((e) => e.message).join('; ')}`,
      );
    }
    return answer?.data;
  }

  /** The devices of the account (cloud records: id, thing_name, shadow, info...). */
  async listDevices() {
    const data = await this.#graphql(USER_QUERY, { email: this.email });
    const user = data?.getUserByEmail?.items?.[0];
    return user?.devices?.items ?? [];
  }

  /** One device, with its fresh shadow and info. */
  async getDevice(id) {
    const data = await this.#graphql(DEVICE_QUERY, { id });
    if (!data?.getDevice) {
      throw new RinnaiError(`Rinnai device ${id} not found`);
    }
    return data.getDevice;
  }

  /** Send settings to the device shadow, e.g. { set_operation_enabled: true }. */
  async setShadow(thingName, settings) {
    await this.#request(`${SHADOW_URL}/${encodeURIComponent(thingName)}/shadow`, {
      method: 'PATCH',
      headers: {
        'User-Agent': 'okhttp/3.12.1',
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json, text/plain, */*',
        Authorization: `Bearer ${await this.#token()}`,
      },
      body: JSON.stringify(settings),
    });
  }
}
