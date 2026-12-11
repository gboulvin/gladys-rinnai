// -----------------------------------------------------------------------------
// The Rinnai service: everything between the Gladys SDK and the Rinnai cloud.
//
// index.js (the entry point) only wires the SDK handlers to the methods below.
// The service owns the cloud client, resolves a Gladys device to its cloud
// heater, publishes the states and fires the scene triggers.
// -----------------------------------------------------------------------------

import { DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { hasCredentials } from '../config.js';
import { RinnaiClient } from '../rinnai/client.js';
import {
  ERROR_DETECTED_TRIGGER,
  FEATURE,
  PARAM_RINNAI_ID,
  PARAM_THING_NAME,
  buildDevice,
  deviceIds,
  readErrorCode,
  readState,
  toNumber,
} from './waterHeater.js';

// Every scene trigger key the code fires: each one must be declared in the
// manifest `scene_triggers` (checked by the tests).
export const SCENE_TRIGGER_KEYS = [ERROR_DETECTED_TRIGGER];

// Gladys' poll ticks drift by a few milliseconds: a read due within the next
// half-minute runs now, so a 300 s interval does not slip to 360 s.
const POLL_TOLERANCE_MS = DEVICE_POLL_FREQUENCIES.EVERY_MINUTES / 2;

// Heartbeat: an unchanged value is re-sent every 30 minutes, to stay dated.
const HEARTBEAT_MS = 30 * 60 * 1000;

/** Error with a message in the four languages of the integration. */
export class UserError extends Error {
  constructor(messages) {
    super(messages.en);
    this.messages = messages;
  }
}

export const MESSAGES = {
  noCredentials: {
    en: 'Enter the e-mail and password of your Rinnai account first.',
    fr: "Saisissez d'abord l'e-mail et le mot de passe de votre compte Rinnai.",
    de: 'Geben Sie zuerst E-Mail und Passwort Ihres Rinnai-Kontos ein.',
    es: 'Introduzca primero el correo y la contraseña de su cuenta Rinnai.',
  },
  unknownDevice: {
    en: 'Unknown Rinnai device.',
    fr: 'Appareil Rinnai inconnu.',
    de: 'Unbekanntes Rinnai-Gerät.',
    es: 'Dispositivo Rinnai desconocido.',
  },
};

export class RinnaiService {
  /**
   * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
   * @param {{ createClient?: (credentials: object) => object, now?: () => number }} [options]
   */
  constructor(
    gladys,
    { createClient = (credentials) => new RinnaiClient(credentials), now = Date.now } = {},
  ) {
    this.gladys = gladys;
    this.createClient = createClient;
    this.now = now;
    this.config = null;
    this.client = null;
    this.clientKey = '';
    this.known = new Map(); // device external_id -> { rinnaiId, thingName }
    this.lastReads = new Map(); // device external_id -> timestamp
    this.lastErrors = new Map(); // device external_id -> last error code seen
  }

  /** Apply a (new) configuration: a new client when the credentials changed. */
  configure(config) {
    this.config = config;
    const key = `${config.email}\n${config.password}`;
    if (key !== this.clientKey) {
      this.clientKey = key;
      this.client = hasCredentials(config)
        ? this.createClient({ email: config.email, password: config.password })
        : null;
    }
  }

  #requireClient() {
    if (!this.client) {
      throw new UserError(MESSAGES.noCredentials);
    }
    return this.client;
  }

  /** The cloud heater behind a Gladys device or external id. */
  #resolve(deviceOrId) {
    const externalId = typeof deviceOrId === 'string' ? deviceOrId : deviceOrId.external_id;
    const params = typeof deviceOrId === 'string' ? undefined : deviceOrId.params;
    const fromParams = (list) => {
      const value = (name) => list?.find((p) => p.name === name)?.value;
      return value(PARAM_RINNAI_ID)
        ? { rinnaiId: value(PARAM_RINNAI_ID), thingName: value(PARAM_THING_NAME) }
        : undefined;
    };
    const target =
      fromParams(params) ??
      fromParams(this.gladys.devices?.find((d) => d.external_id === externalId)?.params) ??
      this.known.get(externalId);
    if (!target) {
      throw new UserError(MESSAGES.unknownDevice);
    }
    this.known.set(externalId, target);
    return { externalId, ...target };
  }

  /** Discovery: the heaters of the account, as Gladys devices. */
  async discover() {
    const records = await this.#requireClient().listDevices();
    return records.map((record) => {
      const device = buildDevice(this.gladys, record, this.config);
      this.known.set(device.external_id, {
        rinnaiId: String(record.id),
        thingName: String(record.thing_name ?? ''),
      });
      return device;
    });
  }

  /** Login + discovery, for the "test connection" action. */
  async testConnection() {
    const records = await this.#requireClient().listDevices();
    return records.length;
  }

  /** Publish the states of a record; fire the error trigger on a new error. */
  async #publish(externalId, record) {
    const ids = deviceIds(this.gladys, record.id ?? this.known.get(externalId)?.rinnaiId);
    const states = Object.entries(readState(record)).map(([key, state]) => ({
      device_feature_external_id: ids.feature(key),
      state,
    }));
    if (states.length > 0) {
      await this.gladys.publishChangedStates(states, { heartbeat: HEARTBEAT_MS });
    }
    await this.#watchError(externalId, record);
  }

  async #watchError(externalId, record) {
    const code = readErrorCode(record);
    const first = !this.lastErrors.has(externalId);
    const previous = this.lastErrors.get(externalId);
    this.lastErrors.set(externalId, code);
    // The first reading only sets the baseline: no event for an old error.
    if (first || code === undefined || code === previous) {
      return;
    }
    await this.gladys.publishSceneEvent(ERROR_DETECTED_TRIGGER, {
      device: externalId,
      device_name: record.device_name ?? '',
      error_code: code,
    });
  }

  /** Read a heater now and publish its states. */
  async refresh(deviceOrId) {
    const target = this.#resolve(deviceOrId);
    const record = await this.#requireClient().getDevice(target.rinnaiId);
    await this.#publish(target.externalId, { ...record, id: record.id ?? target.rinnaiId });
    this.lastReads.set(target.externalId, this.now());
    return record;
  }

  /**
   * `onPoll`: read at the interval the user chose. Resolves true when the
   * heater was read, false when the poll was skipped (not due yet).
   */
  async poll(device) {
    const last = this.lastReads.get(device.external_id);
    if (
      last !== undefined &&
      this.now() - last < this.config.poll_frequency * 1000 - POLL_TOLERANCE_MS
    ) {
      return false;
    }
    await this.refresh(device);
    return true;
  }

  // --- Commands -------------------------------------------------------------

  async #command(deviceOrId, settings, publishedStates) {
    const target = this.#resolve(deviceOrId);
    await this.#requireClient().setShadow(target.thingName, settings);
    // The cloud does not echo the new shadow at once: publish what we sent, the
    // next poll confirms it.
    const ids = deviceIds(this.gladys, target.rinnaiId);
    for (const [key, state] of publishedStates) {
      await this.gladys.publishState(ids.feature(key), state);
    }
  }

  setPower(deviceOrId, on) {
    return this.#command(deviceOrId, { set_operation_enabled: on }, [[FEATURE.POWER, on ? 1 : 0]]);
  }

  setTemperature(deviceOrId, temperature) {
    const value = toNumber(temperature);
    if (value === undefined) {
      throw new Error(`Invalid temperature: ${temperature}`);
    }
    return this.#command(
      deviceOrId,
      { set_priority_status: true, set_domestic_temperature: String(Math.round(value)) },
      [[FEATURE.TARGET, Math.round(value)]],
    );
  }

  startRecirculation(deviceOrId, minutes = this.config.recirculation_duration) {
    const duration = Math.round(Math.min(60, Math.max(1, Number(minutes) || 1)));
    return this.#command(
      deviceOrId,
      { recirculation_duration: String(duration), set_recirculation_enabled: true },
      [[FEATURE.RECIRCULATION, 1]],
    );
  }

  stopRecirculation(deviceOrId) {
    return this.#command(deviceOrId, { set_recirculation_enabled: false }, [
      [FEATURE.RECIRCULATION, 0],
    ]);
  }

  /** `onSetValue`: route a feature command to the matching cloud setting. */
  async setValue(device, feature, value) {
    const ids = deviceIds(this.gladys, this.#resolve(device).rinnaiId);
    switch (feature.external_id) {
      case ids.feature(FEATURE.POWER):
        return this.setPower(device, value === 1);
      case ids.feature(FEATURE.TARGET):
        return this.setTemperature(device, value);
      case ids.feature(FEATURE.RECIRCULATION):
        return value === 1 ? this.startRecirculation(device) : this.stopRecirculation(device);
      default:
        throw new Error(`Feature ${feature.external_id} is read-only`);
    }
  }

  /** The Rinnai devices created in Gladys, as { external_id, name }. */
  createdDevices() {
    return (this.gladys.devices ?? [])
      .filter((d) => d.params?.some((p) => p.name === PARAM_RINNAI_ID))
      .map((d) => ({ external_id: d.external_id, name: d.name }));
  }
}
