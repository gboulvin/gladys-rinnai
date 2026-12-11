// -----------------------------------------------------------------------------
// Entry point of the Rinnai integration for Gladys.
//
// This file only wires the SDK to the service (src/devices/index.js): it
// registers the handlers BEFORE connect(), then connects. The SDK reads
// GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN and GLADYS_INTEGRATION_SELECTOR
// from the environment by itself.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { hasCredentials, normalizeConfig } from './src/config.js';
import { MESSAGES, RinnaiService, UserError } from './src/devices/index.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();
const service = new RinnaiService(gladys);
service.configure(normalizeConfig());

// A UserError carries its own four-language message: show it as is.
function toUserMessage(err) {
  if (err instanceof UserError) {
    return err.messages;
  }
  return {
    en: `Rinnai cloud error: ${err.message}`,
    fr: `Erreur du cloud Rinnai : ${err.message}`,
    de: `Rinnai-Cloud-Fehler: ${err.message}`,
    es: `Error de la nube de Rinnai: ${err.message}`,
  };
}

async function publishDevices() {
  await gladys.publishDiscoveredDevices(await service.discover());
}

// --- Discovery ---------------------------------------------------------------
gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> reading the heaters of the account');
  try {
    await publishDevices();
  } catch (err) {
    await gladys.setConnectionStatus(false, toUserMessage(err)).catch(() => {});
    throw err;
  }
});

// --- Commands ----------------------------------------------------------------
gladys.onSetValue(async (device, feature, value) => {
  logger.info(`onSetValue <- ${feature.external_id} = ${value}`);
  await service.setValue(device, feature, value);
});

// --- Polling: Gladys polls once a minute, the service honors the user interval
gladys.onPoll(async (device) => {
  if (!(await service.poll(device))) {
    logger.debug(`onPoll skipped (not due) for ${device.external_id}`);
  }
});

// --- Manifest action: "Test the connection" button ---------------------------
gladys.onAction('test_connection', async () => {
  try {
    const count = await service.testConnection();
    await gladys.setConnectionStatus(true);
    return {
      en: `Connected to the Rinnai cloud: ${count} device(s) found.`,
      fr: `Connecté au cloud Rinnai : ${count} appareil(s) trouvé(s).`,
      de: `Mit der Rinnai-Cloud verbunden: ${count} Gerät(e) gefunden.`,
      es: `Conectado a la nube de Rinnai: ${count} dispositivo(s) encontrado(s).`,
    };
  } catch (err) {
    await gladys.setConnectionStatus(false, toUserMessage(err)).catch(() => {});
    throw new Error(toUserMessage(err).en, { cause: err });
  }
});

// --- Scene actions -----------------------------------------------------------
for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(key, (fields) => handler({ service, fields }));
}

// --- Dashboard widgets -------------------------------------------------------
for (const [key, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(key, ({ settings }) => widget.get({ service, settings }));
  gladys.onWidgetAction(key, (actionKey, params) => widget.action({ service, actionKey, params }));
}

// --- Configuration -----------------------------------------------------------
async function applyConfig(raw) {
  service.configure(normalizeConfig(raw));
  if (!hasCredentials(service.config)) {
    await gladys.setConnectionStatus(false, MESSAGES.noCredentials);
    return;
  }
  try {
    // Idempotent upsert by external_id: the temperature unit changes the features.
    await publishDevices();
    await gladys.setConnectionStatus(true);
  } catch (err) {
    logger.error('Cannot reach the Rinnai cloud', err.message);
    await gladys.setConnectionStatus(false, toUserMessage(err));
  }
  refreshWidgets(gladys);
}

gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  await applyConfig(newConfig);
});

gladys.on('connected', async () => {
  try {
    await applyConfig(await gladys.getConfig());
  } catch (err) {
    logger.error('Post-connection initialization failed', err);
    await gladys.setConnectionStatus(false, toUserMessage(err)).catch(() => {});
  }
});

gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
});

logger.info('Starting the Rinnai integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
