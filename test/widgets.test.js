import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { HEATER_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { setup } from './helpers.js';

const widget = WIDGETS[HEATER_WIDGET];

async function discovered() {
  const ctx = setup();
  const [device] = await ctx.service.discover();
  return { ...ctx, device };
}

test('without a chosen heater the widget asks for one', async () => {
  const { service } = await discovered();
  const content = await widget.get({ service, settings: {} });
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components[0].type, 'text');
});

test('the heater content is valid and its live tiles are published features', async () => {
  const { service, device } = await discovered();
  const content = await widget.get({ service, settings: { device: device.external_id } });
  assert.deepEqual(validateWidgetContent(content), []);
  const featureIds = new Set(device.features.map((f) => f.external_id));
  const tiles = content.components.filter((c) => c.device_feature);
  assert.equal(tiles.length, 2);
  for (const tile of tiles) {
    assert.ok(featureIds.has(tile.device_feature), `unknown feature ${tile.device_feature}`);
  }
  assert.ok(content.components.some((c) => c.type === 'status'));
});

test('the widget still renders when the cloud is down', async () => {
  const { service, client, device } = await discovered();
  client.getDevice = async () => {
    throw new Error('offline');
  };
  const content = await widget.get({ service, settings: { device: device.external_id } });
  assert.deepEqual(validateWidgetContent(content), []);
  assert.ok(!content.components.some((c) => c.type === 'status'));
});

test('every button action is handled and answers a short toast', async () => {
  const { service, client, device } = await discovered();
  const content = await widget.get({ service, settings: { device: device.external_id } });
  const buttons = content.components.filter((c) => c.type === 'button');
  assert.equal(buttons.length, 2);
  for (const { action } of buttons) {
    const message = await widget.action({ service, actionKey: action.key, params: action.params });
    assert.ok(message.en.length <= 200);
  }
  assert.equal(client.calls.filter(([name]) => name === 'setShadow').length, 2);
});

test('an unknown widget action is refused', async () => {
  const { service } = await discovered();
  await assert.rejects(widget.action({ service, actionKey: 'nope', params: {} }), /Unknown/);
});

test('refreshWidgets nudges every widget', async () => {
  const { gladys } = await discovered();
  refreshWidgets(gladys);
  assert.deepEqual(gladys.fake.widgetRefreshes, [HEATER_WIDGET]);
});
