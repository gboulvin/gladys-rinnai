// Shared test doubles: a fake Rinnai cloud client (no network, ever).
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { normalizeConfig } from '../src/config.js';
import { RinnaiService } from '../src/devices/index.js';

export const RECORD = {
  id: 'dev-123',
  thing_name: 'thing-abc',
  device_name: 'Basement heater',
  model: 'RE180',
  shadow: {
    operation_enabled: 'true',
    set_domestic_temperature: '120',
    recirculation_enabled: false,
    minimum_domestic_temperature: '98',
    maximum_domestic_temperature: '140',
  },
  info: { domestic_temperature: '118', domestic_combustion: 'false', error_code: '0' },
};

export function createFakeClient(record = RECORD) {
  const calls = [];
  return {
    calls,
    record: structuredClone(record),
    async listDevices() {
      calls.push(['listDevices']);
      return [this.record];
    },
    async getDevice(id) {
      calls.push(['getDevice', id]);
      return structuredClone(this.record);
    },
    async setShadow(thingName, settings) {
      calls.push(['setShadow', thingName, settings]);
    },
  };
}

export function setup({ config = {}, now } = {}) {
  const client = createFakeClient();
  const gladys = createFakeGladys();
  const service = new RinnaiService(gladys, { createClient: () => client, now });
  service.configure(normalizeConfig({ email: 'me@example.com', password: 'pw', ...config }));
  return { client, gladys, service };
}
