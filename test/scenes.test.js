import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { setup } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);

async function discovered() {
  const ctx = setup();
  const [device] = await ctx.service.discover();
  return { ...ctx, id: device.external_id };
}

const settings = (client) => client.calls.filter(([name]) => name === 'setShadow').map((c) => c[2]);

test('start_recirculation uses the given duration, or the configured one', async () => {
  const { service, client, id } = await discovered();
  assert.deepEqual(
    await SCENE_ACTIONS.start_recirculation({ service, fields: { device: id, duration: 12 } }),
    { done: true },
  );
  await SCENE_ACTIONS.start_recirculation({ service, fields: { device: id } });
  assert.deepEqual(
    settings(client).map((s) => s.recirculation_duration),
    ['12', '5'],
  );
});

test('stop_recirculation and set_temperature send their command', async () => {
  const { service, client, id } = await discovered();
  await SCENE_ACTIONS.stop_recirculation({ service, fields: { device: id } });
  await SCENE_ACTIONS.set_temperature({ service, fields: { device: id, temperature: 130 } });
  assert.deepEqual(settings(client), [
    { set_recirculation_enabled: false },
    { set_priority_status: true, set_domestic_temperature: '130' },
  ]);
});

test('refresh returns the water temperature', async () => {
  const { service, id } = await discovered();
  assert.deepEqual(await SCENE_ACTIONS.refresh({ service, fields: { device: id } }), {
    temperature: 118,
  });
});

test('an invalid temperature fails the action', async () => {
  const { service, id } = await discovered();
  await assert.rejects(
    SCENE_ACTIONS.set_temperature({ service, fields: { device: id, temperature: 'hot' } }),
    /Invalid temperature/,
  );
});

test('every output an action returns is declared in the manifest', async () => {
  const { service, id } = await discovered();
  const fields = { device: id, temperature: 120 };
  for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
    const declared = manifest.scene_actions.find((a) => a.key === key).outputs.map((o) => o.key);
    const outputs = await handler({ service, fields });
    for (const name of Object.keys(outputs)) {
      assert.ok(declared.includes(name), `${key}: undeclared output ${name}`);
    }
  }
});

test('the error_detected variables match what the service publishes', async () => {
  const { service, gladys, client, id } = await discovered();
  await service.refresh(id);
  client.record.info.error_code = '14';
  await service.refresh(id);
  const trigger = manifest.scene_triggers.find((t) => t.key === 'error_detected');
  const declared = [...trigger.fields, ...trigger.variables].map((f) => f.key);
  for (const name of Object.keys(gladys.fake.sceneEvents[0].data)) {
    assert.ok(declared.includes(name), `undeclared trigger data key ${name}`);
  }
});
