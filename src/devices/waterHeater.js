// -----------------------------------------------------------------------------
// Device type: RINNAI WATER HEATER (Wi-Fi module).
//
// One Gladys device per heater of the account. Pure functions only: the
// discovery payload and the reading of a cloud record; the I/O lives in
// ./index.js.
//
// External ids are built from the cloud id of the heater (never its name):
// they are forever, Gladys keys history, scenes and dashboards on them.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';

export const DEVICE_TYPE = 'water-heater';

// Device params: what the commands need and the external id does not carry.
export const PARAM_RINNAI_ID = 'rinnai_id';
export const PARAM_THING_NAME = 'thing_name';

// Feature keys, kept in one place so discovery, polling and commands agree.
export const FEATURE = {
  POWER: 'power',
  TARGET: 'target-temperature',
  TEMPERATURE: 'temperature',
  HEATING: 'heating',
  RECIRCULATION: 'recirculation',
};

// Scene trigger key, as declared in the manifest. Keys are forever.
export const ERROR_DETECTED_TRIGGER = 'error_detected';

const TEMPERATURE_RANGE = {
  celsius: { min: 37, max: 60 },
  fahrenheit: { min: 98, max: 140 },
};

export function deviceIds(gladys, rinnaiId) {
  return gladys.externalIds(DEVICE_TYPE, rinnaiId);
}

/** Cloud record of a heater -> discovery payload. */
export function buildDevice(gladys, record, config) {
  const ids = deviceIds(gladys, record.id);
  const fahrenheit = config.temperature_unit === 'fahrenheit';
  const unit = fahrenheit ? DEVICE_FEATURE_UNITS.FAHRENHEIT : DEVICE_FEATURE_UNITS.CELSIUS;
  const range = TEMPERATURE_RANGE[config.temperature_unit];
  const reported = {
    min: toNumber(record.shadow?.minimum_domestic_temperature),
    max: toNumber(record.shadow?.maximum_domestic_temperature),
  };
  const min = reported.min ?? range.min;
  const max = reported.max !== undefined && reported.max > min ? reported.max : range.max;
  return {
    name: record.device_name || record.model || 'Rinnai water heater',
    external_id: ids.device,
    // Gladys reads the device once a minute at most; the user's own interval is
    // applied by skipping polls (see createPoller in ./index.js).
    should_poll: true,
    poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
    params: [
      { name: PARAM_RINNAI_ID, value: String(record.id) },
      { name: PARAM_THING_NAME, value: String(record.thing_name ?? '') },
    ],
    features: [
      {
        name: 'Power',
        external_id: ids.feature(FEATURE.POWER),
        category: DEVICE_FEATURE_CATEGORIES.WATER_HEATER,
        type: DEVICE_FEATURE_TYPES.WATER_HEATER.BINARY,
        min: 0,
        max: 1,
        read_only: false,
        has_feedback: true,
        keep_history: true,
      },
      {
        name: 'Setpoint',
        external_id: ids.feature(FEATURE.TARGET),
        category: DEVICE_FEATURE_CATEGORIES.WATER_HEATER,
        type: DEVICE_FEATURE_TYPES.WATER_HEATER.TARGET_TEMPERATURE,
        unit,
        min,
        max,
        read_only: false,
        has_feedback: true,
        keep_history: true,
      },
      {
        name: 'Water temperature',
        external_id: ids.feature(FEATURE.TEMPERATURE),
        category: DEVICE_FEATURE_CATEGORIES.TEMPERATURE_SENSOR,
        type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
        unit,
        min: 0,
        max: fahrenheit ? 200 : 100,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
      {
        name: 'Heating',
        external_id: ids.feature(FEATURE.HEATING),
        category: DEVICE_FEATURE_CATEGORIES.WATER_HEATER,
        type: DEVICE_FEATURE_TYPES.WATER_HEATER.HEATING,
        min: 0,
        max: 1,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
      {
        name: 'Recirculation',
        external_id: ids.feature(FEATURE.RECIRCULATION),
        category: DEVICE_FEATURE_CATEGORIES.SWITCH,
        type: DEVICE_FEATURE_TYPES.SWITCH.BINARY,
        min: 0,
        max: 1,
        read_only: false,
        has_feedback: true,
        keep_history: true,
      },
    ],
  };
}

export function toNumber(value) {
  if (value === null || value === undefined || value === '') {
    return undefined;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

export function toBoolean(value) {
  if (value === null || value === undefined || value === '') {
    return undefined;
  }
  if (typeof value === 'string') {
    return ['true', '1', 'y', 'yes', 'on'].includes(value.trim().toLowerCase());
  }
  return Boolean(value);
}

/**
 * Read a cloud record. Absent or unreadable values are left out, so a gap in
 * the answer never publishes a made-up 0.
 */
export function readState(record) {
  const shadow = record.shadow ?? {};
  const info = record.info ?? {};
  const state = {};
  const set = (key, value) => {
    if (value !== undefined) {
      state[key] = value;
    }
  };
  const bool = (value) => (value === undefined ? undefined : value ? 1 : 0);
  set(FEATURE.POWER, bool(toBoolean(shadow.operation_enabled)));
  set(FEATURE.TARGET, toNumber(shadow.set_domestic_temperature));
  set(FEATURE.TEMPERATURE, toNumber(info.domestic_temperature));
  set(FEATURE.HEATING, bool(toBoolean(info.domestic_combustion)));
  set(FEATURE.RECIRCULATION, bool(toBoolean(shadow.recirculation_enabled)));
  return state;
}

/** The error code of a record, or undefined when the heater reports none. */
export function readErrorCode(record) {
  const code = record.info?.error_code;
  if (code === null || code === undefined) {
    return undefined;
  }
  const text = String(code).trim();
  return text === '' || /^0+$/.test(text) ? undefined : text;
}
