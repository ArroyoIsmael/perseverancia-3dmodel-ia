// Mini "Open MCT" para el juego. Mismo patrón que src/api/telemetry/TelemetryAPI.js de Open MCT:
// - cada dato es un objeto { identifier, name, telemetry: { values: [...] } }
// - sus valores llevan nombre, unidad y pistas (hints): domain = eje x, range = eje y
// - un proveedor dice qué objetos sabe servir (supportsRequest / supportsSubscribe)
// - los plugins son funciones install(telemetry) que registran objetos y proveedores

export function createTelemetry() {
  const objects = [];
  const providers = [];

  const findProvider = (object, kind) => providers.find((p) => p[kind]?.(object));

  const api = {
    objects,
    install(plugin) {
      plugin(api);
    },
    addObject(object) {
      objects.push(object);
    },
    addProvider(provider) {
      providers.push(provider);
    },
    // Metadatos: qué valor es el eje x (domain) y cuál es el dato (range)
    metadata(object) {
      const values = object.telemetry.values;
      return {
        values,
        domain: values.find((v) => v.hints?.domain),
        range: values.find((v) => v.hints?.range),
      };
    },
    providerOf(object) {
      return findProvider(object, 'supportsRequest') ?? findProvider(object, 'supportsSubscribe');
    },
    // Historial completo (para la gráfica)
    request(object) {
      const p = findProvider(object, 'supportsRequest');
      return p ? p.request(object) : Promise.resolve([]);
    },
    // Datos en vivo; devuelve la función para cancelar la suscripción
    subscribe(object, callback) {
      const p = findProvider(object, 'supportsSubscribe');
      return p ? p.subscribe(object, callback) : () => {};
    },
  };
  return api;
}
