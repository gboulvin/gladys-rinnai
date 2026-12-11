# Rinnai

Rinnai Wi-Fi water heaters in Gladys: water temperature, setpoint, state and recirculation.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **Rinnai** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab and enter the e-mail and password of your **Rinnai Control-R** account, the unit your heater reports temperatures in (Fahrenheit by default), the duration of a recirculation and the refresh interval. The **Test the connection** button checks the account.

The heaters are reached through the **Rinnai cloud**: the Wi-Fi module of the heater has no local API, so there is no local connection and Gladys needs Internet access. The password is only sent to Rinnai.

## Usage

Open the **Discovery** tab of the integration and add your heaters. Each heater has: power (on/off), setpoint, water temperature, burner state (heating) and recirculation (on/off, for the configured duration).

## Scenes and dashboards

- **Trigger**: _Heater error detected_, filtered by heater. Variables: error code and heater name.
- **Actions**: _Start recirculation_ (optional duration), _Stop recirculation_, _Set the setpoint_ (in the heater unit), _Refresh a heater_ (returns the water temperature).
- **Widget** _Water heater_: pick a heater in the widget settings to show the water temperature, setpoint, power, burner and recirculation, with buttons to start or stop the recirculation.

## Limits

The integration follows the cloud API used by the Home Assistant Rinnai integration, which Rinnai does not document: a change on their side can break it. Temperatures are published in the unit chosen in the configuration.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-rinnai/issues).
