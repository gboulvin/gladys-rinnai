// -----------------------------------------------------------------------------
// Scene actions: operations a scene author places in a scene. Each one is
// declared in the manifest `scene_actions` and handled here, keyed by the same
// `key`; index.js registers them with `gladys.onSceneAction`.
//
// Fields arrive RESOLVED (`device` is the external_id chosen in the scene).
// Throwing fails THIS action only. Never fire a scene event as a consequence of
// an action: a scene bound to it would loop through the integration.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  async start_recirculation({ service, fields }) {
    logger.info(`Scene action start_recirculation <- ${fields.device}`);
    await service.startRecirculation(fields.device, fields.duration ?? undefined);
    return { done: true };
  },

  async stop_recirculation({ service, fields }) {
    logger.info(`Scene action stop_recirculation <- ${fields.device}`);
    await service.stopRecirculation(fields.device);
    return { done: true };
  },

  async set_temperature({ service, fields }) {
    logger.info(`Scene action set_temperature <- ${fields.device}`);
    await service.setTemperature(fields.device, fields.temperature);
    return { done: true };
  },

  async refresh({ service, fields }) {
    logger.info(`Scene action refresh <- ${fields.device}`);
    const record = await service.refresh(fields.device);
    const temperature = Number(record.info?.domestic_temperature);
    return { temperature: Number.isFinite(temperature) ? temperature : null };
  },
};
