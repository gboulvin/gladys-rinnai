# Rinnai

Calentadores Rinnai Wi-Fi en Gladys: temperatura del agua, consigna, estado y recirculación.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **Rinnai** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** e introduzca el correo y la contraseña de su cuenta **Rinnai Control-R**, la unidad en la que su calentador indica las temperaturas (Fahrenheit por defecto), la duración de una recirculación y el intervalo de actualización. El botón **Probar la conexión** comprueba la cuenta.

Los calentadores se controlan a través de la **nube de Rinnai**: el módulo Wi-Fi no tiene API local, así que no hay conexión local y Gladys necesita acceso a Internet. La contraseña solo se envía a Rinnai.

## Uso

Abra la pestaña **Descubrimiento** de la integración y añada sus calentadores. Cada uno tiene: alimentación (encendido/apagado), consigna, temperatura del agua, estado del quemador (calentando) y recirculación (encendida/apagada, durante la duración configurada).

## Escenas y paneles

- **Disparador**: _Error del calentador detectado_, filtrable por calentador. Variables: código de error y nombre del calentador.
- **Acciones**: _Iniciar recirculación_ (duración opcional), _Detener recirculación_, _Ajustar la consigna_ (en la unidad del calentador), _Actualizar un calentador_ (devuelve la temperatura del agua).
- **Widget** _Calentador_: elija un calentador en los ajustes del widget para ver la temperatura del agua, la consigna, la alimentación, el quemador y la recirculación, con botones para iniciar o detener la recirculación.

## Límites

La integración sigue la API en la nube que usa la integración Rinnai de Home Assistant, que Rinnai no documenta: un cambio por su parte puede romperla. Las temperaturas se publican en la unidad elegida en la configuración.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad de Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/gboulvin/gladys-rinnai/issues).
