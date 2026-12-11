// -----------------------------------------------------------------------------
// Dashboard widget: the state of one heater, with recirculation shortcuts.
//
// Declared in the manifest `widgets` (key, label, icon, per-instance `settings`:
// the heater to show). The content is declarative (`value`, `status`, `button`):
// the core renders it with its own theme and translations.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { FEATURE, readState } from './devices/waterHeater.js';

const logger = createLogger({ name: 'widgets' });

export const HEATER_WIDGET = 'heater_status';

const ACTIONS = {
  START_RECIRCULATION: 'start_recirculation',
  STOP_RECIRCULATION: 'stop_recirculation',
};

const L = (en, fr, de, es) => ({ en, fr, de, es });

const STATE_LABELS = {
  on: { value: L('On', 'Allumé', 'Ein', 'Encendido'), color: WIDGET_COLORS.SUCCESS },
  off: { value: L('Off', 'Éteint', 'Aus', 'Apagado'), color: WIDGET_COLORS.NEUTRAL },
  heating: { value: L('Heating', 'Chauffe', 'Heizt', 'Calentando'), color: WIDGET_COLORS.WARNING },
  idle: { value: L('Idle', 'Au repos', 'Bereit', 'En reposo'), color: WIDGET_COLORS.NEUTRAL },
  recirculating: {
    value: L('Running', 'En marche', 'Läuft', 'En marcha'),
    color: WIDGET_COLORS.INFO,
  },
  stopped: { value: L('Stopped', 'Arrêtée', 'Gestoppt', 'Parada'), color: WIDGET_COLORS.NEUTRAL },
};

// Computed rows need the last known record; the live tiles follow the states.
export const WIDGETS = {
  [HEATER_WIDGET]: {
    async get({ service, settings }) {
      logger.debug(`onWidgetGet <- ${HEATER_WIDGET}`);
      const externalId = settings?.device;
      if (!externalId) {
        return {
          components: [
            {
              type: 'text',
              text: L(
                'Pick a heater in the widget settings.',
                'Choisissez un chauffe-eau dans les réglages du widget.',
                'Wählen Sie in den Widget-Einstellungen einen Warmwasserbereiter.',
                'Elija un calentador en los ajustes del widget.',
              ),
            },
          ],
        };
      }
      const feature = (key) => `${externalId}:${key}`;
      const record = await service.refresh(externalId).catch((err) => {
        logger.warn(`Widget refresh failed: ${err.message}`);
        return null;
      });
      const state = record ? readState(record) : {};
      const items = [];
      if (record) {
        items.push(
          {
            label: L('Power', 'Alimentation', 'Betrieb', 'Alimentación'),
            icon: 'power',
            ...(state[FEATURE.POWER] === 1 ? STATE_LABELS.on : STATE_LABELS.off),
          },
          {
            label: L('Burner', 'Brûleur', 'Brenner', 'Quemador'),
            icon: 'flame',
            ...(state[FEATURE.HEATING] === 1 ? STATE_LABELS.heating : STATE_LABELS.idle),
          },
          {
            label: L('Recirculation', 'Recirculation', 'Zirkulation', 'Recirculación'),
            icon: 'repeat',
            ...(state[FEATURE.RECIRCULATION] === 1
              ? STATE_LABELS.recirculating
              : STATE_LABELS.stopped),
          },
        );
      }
      return {
        ttl_seconds: 120,
        components: [
          {
            type: 'value',
            label: L(
              'Water temperature',
              "Température de l'eau",
              'Wassertemperatur',
              'Temperatura del agua',
            ),
            icon: 'thermometer',
            device_feature: feature(FEATURE.TEMPERATURE),
          },
          {
            type: 'value',
            label: L('Setpoint', 'Consigne', 'Sollwert', 'Consigna'),
            icon: 'target',
            device_feature: feature(FEATURE.TARGET),
          },
          ...(items.length > 0 ? [{ type: 'status', items }] : []),
          {
            type: 'button',
            label: L(
              'Start recirculation',
              'Lancer la recirculation',
              'Zirkulation starten',
              'Iniciar recirculación',
            ),
            icon: 'play',
            style: 'secondary',
            action: { key: ACTIONS.START_RECIRCULATION, params: { device: externalId } },
          },
          {
            type: 'button',
            label: L(
              'Stop recirculation',
              'Arrêter la recirculation',
              'Zirkulation stoppen',
              'Detener recirculación',
            ),
            icon: 'square',
            style: 'secondary',
            action: { key: ACTIONS.STOP_RECIRCULATION, params: { device: externalId } },
          },
        ],
      };
    },

    async action({ service, actionKey, params }) {
      logger.info(`onWidgetAction <- ${HEATER_WIDGET}.${actionKey}`);
      if (actionKey === ACTIONS.START_RECIRCULATION) {
        await service.startRecirculation(params.device);
        return L(
          'Recirculation started.',
          'Recirculation lancée.',
          'Zirkulation gestartet.',
          'Recirculación iniciada.',
        );
      }
      if (actionKey === ACTIONS.STOP_RECIRCULATION) {
        await service.stopRecirculation(params.device);
        return L(
          'Recirculation stopped.',
          'Recirculation arrêtée.',
          'Zirkulation gestoppt.',
          'Recirculación detenida.',
        );
      }
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};

/** Ask the core to re-pull the widgets now (config change, reconnection). */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
