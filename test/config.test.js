import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, hasCredentials, normalizeConfig } from '../src/config.js';

test('normalizeConfig applies the defaults', () => {
  const config = normalizeConfig();
  assert.equal(config.poll_frequency, DEFAULT_CONFIG.poll_frequency);
  assert.equal(config.temperature_unit, 'fahrenheit');
  assert.equal(config.recirculation_duration, 5);
  assert.equal(hasCredentials(config), false);
});

test('normalizeConfig coerces strings and clamps the numbers', () => {
  const config = normalizeConfig({
    email: '  me@example.com ',
    password: 'secret',
    poll_frequency: '10',
    recirculation_duration: '500',
    temperature_unit: 'celsius',
  });
  assert.equal(config.email, 'me@example.com');
  assert.equal(config.poll_frequency, 60);
  assert.equal(config.recirculation_duration, 60);
  assert.equal(config.temperature_unit, 'celsius');
  assert.equal(hasCredentials(config), true);
});

test('an unknown unit falls back to the default', () => {
  assert.equal(normalizeConfig({ temperature_unit: 'kelvin' }).temperature_unit, 'fahrenheit');
});
