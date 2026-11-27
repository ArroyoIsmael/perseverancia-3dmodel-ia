// Proveedor "Efemérides": tiempo de luz Tierra–Marte calculado en vivo.
// Posiciones con los elementos orbitales aproximados del JPL (Standish, válidos 1800–2050):
// https://ssd.jpl.nasa.gov/planets/approx_pos.html
// Comprobado: da 11 min 22 s el día del aterrizaje, lo mismo que publicó la NASA.

const DEG = Math.PI / 180;
const AU_KM = 149597870.7;
const C_KMS = 299792.458;

// [a, a/siglo, e, e/siglo, I, I/siglo, L, L/siglo, ϖ, ϖ/siglo, Ω, Ω/siglo]
const ELEMENTS = {
  earth: [1.00000261, 0.00000562, 0.01671123, -0.00004392, -0.00001531, -0.01294668,
    100.46457166, 35999.37244981, 102.93768193, 0.32327364, 0, 0],
  mars: [1.52371034, 0.00001847, 0.0933941, 0.00007882, 1.84969142, -0.00813131,
    -4.55343205, 19140.30268499, -23.94362959, 0.44441088, 49.55953891, -0.29257343],
};

const julianDay = (ms) => ms / 86400000 + 2440587.5;

function heliocentric(planet, T) {
  const [a0, a1, e0, e1, I0, I1, L0, L1, w0, w1, O0, O1] = ELEMENTS[planet];
  const a = a0 + a1 * T;
  const e = e0 + e1 * T;
  const I = (I0 + I1 * T) * DEG;
  const L = L0 + L1 * T;
  const varpi = w0 + w1 * T;
  const O = (O0 + O1 * T) * DEG;
  const w = varpi * DEG - O;
  const M = ((L - varpi) % 360) * DEG;
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 8; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(O), sO = Math.sin(O), cI = Math.cos(I), sI = Math.sin(I);
  return [
    (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp,
    (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp,
    sw * sI * xp + cw * sI * yp,
  ];
}

export function earthMarsKm(ms) {
  const T = (julianDay(ms) - 2451545) / 36525;
  const e = heliocentric('earth', T);
  const m = heliocentric('mars', T);
  return Math.hypot(m[0] - e[0], m[1] - e[1], m[2] - e[2]) * AU_KM;
}

// Sol de la misión (día marciano) con la hora solar media de Jezero, como cuenta la NASA.
// Mars Sol Date: Allison & McEwen (2000), también usado por el reloj Mars24 de la NASA.
const JEZERO_LON_E = 77.45;
const TT_MINUS_UTC_S = 69.184;
const marsSolDate = (ms) => (julianDay(ms) + TT_MINUS_UTC_S / 86400 - 2405522.0028779) / 1.0274912517;
const LANDING_MS = Date.UTC(2021, 1, 18, 20, 44); // aterrizaje, 18 feb 2021 (hora en Marte)
const SOL_0 = Math.floor(marsSolDate(LANDING_MS) + JEZERO_LON_E / 360);

export const missionSol = (ms = Date.now()) => marsSolDate(ms) + JEZERO_LON_E / 360 - SOL_0;
export const solToDate = (sol) =>
  new Date(((sol + SOL_0 - JEZERO_LON_E / 360) * 1.0274912517 + 2405522.0028779 - TT_MINUS_UTC_S / 86400 - 2440587.5) * 86400000);

const sample = (ms) => {
  const km = earthMarsKm(ms);
  return { utc: ms, sol: missionSol(ms), valor: km / C_KMS / 60, km };
};

const NS = 'calc.efemerides';

export function lightTimePlugin() {
  return (telemetry) => {
    telemetry.addObject({
      identifier: { namespace: NS, key: 'tiempo-luz' },
      name: 'Tiempo de luz Tierra–Marte',
      telemetry: {
        values: [
          { key: 'sol', name: 'Sol', unit: 'sol', hints: { domain: 1 } },
          { key: 'utc', name: 'Hora', unit: 'UTC', format: 'utc', hints: { domain: 2 } },
          { key: 'valor', name: 'Tiempo de luz', unit: 'min', format: 'duracion', hints: { range: 1 } },
        ],
      },
      explain(latest) {
        const mkm = Math.round(latest.km / 1e6);
        return `Lo que tarda una orden en llegar desde la Tierra, a la velocidad de la luz. Por eso Percy no se maneja con joystick: recibe el plan del día y lo hace solo. Marte está a ${mkm} millones de km.`;
      },
    });

    telemetry.addProvider({
      name: 'Efemérides JPL · calculado en vivo',
      supportsRequest: (o) => o.identifier.namespace === NS,
      supportsSubscribe: (o) => o.identifier.namespace === NS,
      // Historial: un punto por día desde el aterrizaje hasta ahora
      async request() {
        const now = Date.now();
        const out = [];
        for (let t = LANDING_MS; t < now; t += 86400000) out.push(sample(t));
        out.push(sample(now));
        return out;
      },
      // En vivo: un dato por segundo
      subscribe(_o, callback) {
        const id = setInterval(() => callback(sample(Date.now())), 1000);
        return () => clearInterval(id);
      },
    });
  };
}
