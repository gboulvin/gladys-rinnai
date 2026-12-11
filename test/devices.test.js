import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { UserError } from '../src/devices/index.js';
import {
  ERROR_DETECTED_TRIGGER,
  FEATURE,
  buildDevice,
  readErrorCode,
  readState,
} from '../src/devices/waterHeater.js';
import { normalizeConfig } from '../src/config.js';
import { RECORD, setup } from './helpers.js';

test('Gladys accepts the discovery payload and every feature carries its columns', async () => {
  const gladys = createFakeGladys();
  const device = buildDevice(gladys, RECORD, normalizeConfig());
  await gladys.publishDiscoveredDevices([device]);
  assert.equal(gladys.fake.discoveredDevices.length, 1);
  for (const feature of device.features) {
    assert.ok(feature.name, 'name');
    assert.ok(Number.isFinite(feature.min) && Number.isFinite(feature.max), 'range');
    assert.ok(feature.min <= feature.max, 'min <= max');
    assert.equal(typeof feature.read_only, 'boolean');
    assert.equal(typeof feature.has_feedback, 'boolean');
  }
});

test('the external id comes from the cloud id, not from the name', () => {
  const gladys = createFakeGladys();
  const renamed = { ...RECORD, device_name: 'Another name' };
  assert.equal(
    buildDevice(gladys, RECORD, normalizeConfig()).external_id,
    buildDevice(gladys, renamed, normalizeConfig()).external_id,
  );
});

test('the setpoint range follows the heater and the configured unit', () => {
  const gladys = createFakeGladys();
  const target = (record, unit) =>
    buildDevice(gladys, record, normalizeConfig({ temperature_unit: unit })).features.find((f) =>
      f.external_id.endsWith(FEATURE.TARGET),
    );
  assert.deepEqual([target(RECORD, 'fahrenheit').min, target(RECORD, 'fahrenheit').max], [98, 140]);
  const bare = { ...RECORD, shadow: {} };
  assert.deepEqual([target(bare, 'celsius').min, target(bare, 'celsius').max], [37, 60]);
  assert.equal(target(bare, 'celsius').unit, 'celsius');
});

test('readState reads the cloud record and skips what is missing', () => {
  assert.deepEqual(readState(RECORD), {
    [FEATURE.POWER]: 1,
    [FEATURE.TARGET]: 120,
    [FEATURE.TEMPERATURE]: 118,
    [FEATURE.HEATING]: 0,
    [FEATURE.RECIRCULATION]: 0,
  });
  assert.deepEqual(readState({ shadow: {}, info: {} }), {});
});

test('an error code of 0 or empty is no error', () => {
  assert.equal(readErrorCode(RECORD), undefined);
  assert.equal(readErrorCode({ info: { error_code: '' } }), undefined);
  assert.equal(readErrorCode({ info: { error_code: 11 } }), '11');
});

test('discovery lists the heaters of the account', async () => {
  const { service } = setup();
  const devices = await service.discover();
  assert.equal(devices.length, 1);
  assert.equal(devices[0].name, 'Basement heater');
});

test('without credentials the service explains what to do', async () => {
  const { service } = setup({ config: { email: '', password: '' } });
  await assert.rejects(service.discover(), UserError);
});

test('poll publishes the states, then skips until the interval has elapsed', async () => {
  let time = 1_000_000;
  const { service, gladys, client } = setup({ now: () => time, config: { poll_frequency: 300 } });
  const [device] = await service.discover();
  assert.equal(await service.poll(device), true);
  assert.equal(gladys.fake.states.length, 5);
  time += 60_000;
  assert.equal(await service.poll(device), false, 'not due after a minute');
  time += 4 * 60_000;
  assert.equal(await service.poll(device), true, 'due after five minutes');
  assert.equal(client.calls.filter(([name]) => name === 'getDevice').length, 2);
});

test('a new error code fires error_detected once, the first reading never does', async () => {
  const { service, gladys, client } = setup();
  const [device] = await service.discover();
  client.record.info.error_code = '11';
  await service.refresh(device);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'baseline only');

  client.record.info.error_code = '12';
  await service.refresh(device);
  await service.refresh(device);
  assert.equal(gladys.fake.sceneEvents.length, 1, 'one event per new code');
  assert.equal(gladys.fake.sceneEvents[0].key, ERROR_DETECTED_TRIGGER);
  assert.equal(gladys.fake.sceneEvents[0].data.error_code, '12');
  assert.equal(gladys.fake.sceneEvents[0].data.device, device.external_id);
});

test('commands go to the heater shadow and publish the new state', async () => {
  const { service, gladys, client } = setup();
  const [device] = await service.discover();
  const feature = (key) => device.features.find((f) => f.external_id.endsWith(key));

  await service.setValue(device, feature(FEATURE.POWER), 0);
  await service.setValue(device, feature(FEATURE.TARGET), 125);
  await service.setValue(device, feature(FEATURE.RECIRCULATION), 1);
  await service.setValue(device, feature(FEATURE.RECIRCULATION), 0);

  assert.deepEqual(
    client.calls
      .filter(([name]) => name === 'setShadow')
      .map(([, thing, settings]) => [thing, settings]),
    [
      ['thing-abc', { set_operation_enabled: false }],
      ['thing-abc', { set_priority_status: true, set_domestic_temperature: '125' }],
      ['thing-abc', { recirculation_duration: '5', set_recirculation_enabled: true }],
      ['thing-abc', { set_recirculation_enabled: false }],
    ],
  );
  assert.deepEqual(
    gladys.fake.states.map((s) => s.state),
    [0, 125, 1, 0],
  );
});

test('a read-only feature refuses a command', async () => {
  const { service } = setup();
  const [device] = await service.discover();
  const heating = device.features.find((f) => f.external_id.endsWith(FEATURE.HEATING));
  await assert.rejects(service.setValue(device, heating, 1), /read-only/);
});

test('an unknown device is refused', async () => {
  const { service } = setup();
  await assert.rejects(service.startRecirculation('ext:nope'), UserError);
});

test('a device is resolved from its params, after a restart too', async () => {
  const { service, client } = setup();
  const [device] = await service.discover();
  const restarted = setup().service;
  await restarted.refresh({ external_id: device.external_id, params: device.params });
  assert.ok(client.calls.length >= 1);
});
