# Rinnai

Rinnai-WLAN-Warmwasserbereiter in Gladys: Wassertemperatur, Sollwert, Status und Zirkulation.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **Rinnai** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Tab **Konfiguration** und geben Sie E-Mail und Passwort Ihres **Rinnai-Control-R**-Kontos ein, dazu die Einheit, in der Ihr Gerät Temperaturen meldet (standardmäßig Fahrenheit), die Dauer einer Zirkulation und das Aktualisierungsintervall. Mit **Verbindung testen** prüfen Sie das Konto.

Die Geräte werden über die **Rinnai-Cloud** erreicht: Das WLAN-Modul hat keine lokale API, es gibt also keine lokale Verbindung und Gladys braucht Internetzugang. Das Passwort wird nur an Rinnai gesendet.

## Verwendung

Öffnen Sie den Tab **Erkennung** der Integration und fügen Sie Ihre Geräte hinzu. Jedes Gerät hat: Betrieb (Ein/Aus), Sollwert, Wassertemperatur, Brennerstatus (Heizen) und Zirkulation (Ein/Aus, für die konfigurierte Dauer).

## Szenen und Dashboards

- **Auslöser**: _Geräte-Fehler erkannt_, nach Gerät filterbar. Variablen: Fehlercode und Gerätename.
- **Aktionen**: _Zirkulation starten_ (optionale Dauer), _Zirkulation stoppen_, _Sollwert einstellen_ (in der Geräteeinheit), _Gerät aktualisieren_ (liefert die Wassertemperatur).
- **Widget** _Warmwasserbereiter_: Wählen Sie in den Widget-Einstellungen ein Gerät, um Wassertemperatur, Sollwert, Betrieb, Brenner und Zirkulation anzuzeigen, mit Schaltflächen zum Starten und Stoppen der Zirkulation.

## Einschränkungen

Die Integration folgt der Cloud-API, die auch die Rinnai-Integration von Home Assistant nutzt und die Rinnai nicht dokumentiert: Eine Änderung auf deren Seite kann sie beeinträchtigen. Temperaturen werden in der konfigurierten Einheit veröffentlicht.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-rinnai/issues).
