// -----------------------------------------------------------------------------
// Integration configuration, filled in by the user from the manifest
// `config_schema` (read with `gladys.getConfig()`, updated through
// `gladys.onConfigUpdated()`). This module gives defaults and normalizes the
// received object, so the rest of the code never deals with `undefined`.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values of the manifest.
export const DEFAULT_CONFIG = {
  // Seconds between two reads of a heater. Gladys polls at most once a minute:
  // slower intervals are applied by skipping polls (see src/devices/index.js).
  poll_frequency: 300,
  // Unit the heater reports its temperatures in ('celsius' | 'fahrenheit').
  temperature_unit: 'fahrenheit',
  // Minutes of a recirculation started from Gladys.
  recirculation_duration: 5,
};

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const number = (value, fallback, min, max) => {
    const n = Number(value ?? fallback);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  return {
    email: typeof raw.email === 'string' ? raw.email.trim() : '',
    password: typeof raw.password === 'string' ? raw.password : '',
    poll_frequency: number(raw.poll_frequency, DEFAULT_CONFIG.poll_frequency, 60, 3600),
    temperature_unit: raw.temperature_unit === 'celsius' ? 'celsius' : 'fahrenheit',
    recirculation_duration: Math.round(
      number(raw.recirculation_duration, DEFAULT_CONFIG.recirculation_duration, 1, 60),
    ),
  };
}

/** True when the account credentials are filled in. */
export function hasCredentials(config) {
  return config.email !== '' && config.password !== '';
}
