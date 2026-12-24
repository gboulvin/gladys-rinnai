# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-24

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

## [1.1.0] - 2026-12-11

### Added

- First version of the Rinnai integration, created from the Gladys JavaScript template.
- Rinnai water heaters through the Rinnai cloud (account login, no local API): power, setpoint, water temperature, burner state and recirculation.
- Scene trigger `error_detected`, scene actions (start/stop recirculation, set the setpoint, refresh) and the `heater_status` dashboard widget.
- "Test the connection" action, manifest texts in English, French, German and Spanish, new cover image and documentation.

### Changed

- Updated the SDK check: `@gladysassistant/integration-sdk` is already at its latest version (0.16.1).

### Removed

- The template demo devices (weather station, plug, light, switch, motion sensor, camera), the Open-Meteo example and their tests.

[Unreleased]: https://github.com/gboulvin/gladys-rinnai/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/gboulvin/gladys-rinnai/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/gboulvin/gladys-rinnai/releases/tag/v1.1.0
