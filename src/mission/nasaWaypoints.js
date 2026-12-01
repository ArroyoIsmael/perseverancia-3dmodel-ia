// Proveedor "NASA": historial de manejos real de Perseverance (mapa MMGIS de la misión M20).
// Cada parada trae sol, distancia total, altura y orientación del rover.
// Solo usamos las paradas de fin de manejo (final === 'y'): las intermedias no traen distancia.

export const WAYPOINTS_URL = 'https://mars.nasa.gov/mmgis-maps/M20/Layers/json/M20_waypoints.json';
// Se pide a través del proxy de vite.config.js (la CDN de la NASA no siempre manda CORS)
// En desarrollo pasa por el proxy de Vite. En GitHub Pages (sitio estático, sin proxy) usa la copia
// que el workflow de despliegue descarga de la NASA justo antes de construir.
const FETCH_URL = import.meta.env.DEV
  ? '/nasa/mmgis-maps/M20/Layers/json/M20_waypoints.json'
  : `${import.meta.env.BASE_URL}data/M20_waypoints.json`;
const NS = 'nasa.m20';

const fmt = (n, d = 0) => n.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });

// Cada dato: de qué campo del JSON sale y cómo se pasa a su unidad
const DATOS = [
  {
    key: 'distancia',
    name: 'Distancia recorrida',
    unit: 'km',
    decimals: 2,
    source: 'dist_total_m',
    toUnit: (m) => m / 1000,
    explain(latest, history) {
      const manejos = history.filter((d, i) => i > 0 && d.valor > history[i - 1].valor).length;
      const media = Math.round((latest.valor * 1000) / Math.max(1, manejos));
      return `Todo lo que Percy ha rodado desde que aterrizó, sumando ${fmt(manejos)} manejos. Va despacio a propósito: unos ${fmt(media)} m por manejo, mirando dónde pisa.`;
    },
  },
  {
    key: 'altura',
    name: 'Altura del terreno',
    unit: 'm',
    decimals: 0,
    source: 'elev_geoid',
    toUnit: (m) => m,
    valid: (m) => m > -9000, // -9999 = sin dato
    explain(latest, history) {
      const delta = Math.round(latest.valor - history[0].valor);
      const verbo = delta >= 0 ? 'subido' : 'bajado';
      return `Altura respecto al "nivel del mar" de Marte, que no tiene mar: es solo una referencia. Desde el fondo del cráter Jezero, donde aterrizó, ha ${verbo} ${fmt(Math.abs(delta))} m.`;
    },
  },
  {
    key: 'inclinacion',
    name: 'Inclinación',
    unit: '°',
    decimals: 1,
    source: 'tilt',
    toUnit: (deg) => deg,
    explain(latest, history) {
      const max = history.reduce((a, d) => (d.valor > a.valor ? d : a));
      return `Cuánto está ladeado Percy en su última parada: 0° es suelo plano. Lo más inclinado que ha quedado en toda la misión fue ${fmt(max.valor, 1)}°, en el sol ${max.sol}.`;
    },
  },
];

export function nasaWaypointsPlugin() {
  return (telemetry) => {
    let rows = null; // se descarga una sola vez para los tres datos
    const load = () =>
      (rows ??= fetch(FETCH_URL)
        .then((r) => {
          if (!r.ok) throw new Error(`La NASA respondió ${r.status}`);
          return r.json();
        })
        .then((geo) =>
          geo.features
            .map((f) => f.properties)
            .filter((p) => p.final === 'y')
            .sort((a, b) => a.sol - b.sol),
        )
        .catch((err) => {
          rows = null; // deja reintentar
          throw err;
        }));

    for (const d of DATOS) {
      telemetry.addObject({
        identifier: { namespace: NS, key: d.key },
        name: d.name,
        telemetry: {
          values: [
            { key: 'sol', name: 'Sol', unit: 'sol', hints: { domain: 1 } },
            { key: 'valor', name: d.name, unit: d.unit, decimals: d.decimals, source: d.source, hints: { range: 1 } },
          ],
        },
        explain: d.explain,
      });
    }

    telemetry.addProvider({
      name: 'NASA · M20_waypoints.json',
      url: WAYPOINTS_URL,
      supportsRequest: (o) => o.identifier.namespace === NS,
      async request(o) {
        const d = DATOS.find((x) => x.key === o.identifier.key);
        const all = await load();
        return all
          .filter((p) => Number.isFinite(p[d.source]) && (!d.valid || d.valid(p[d.source])))
          .map((p) => ({ sol: p.sol, valor: d.toUnit(p[d.source]) }));
      },
    });
  };
}
