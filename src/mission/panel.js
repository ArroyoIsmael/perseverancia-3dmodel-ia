// Vista "control de misión": una tarjeta por objeto de telemetría.
// Igual que una vista de Open MCT, no sabe de dónde vienen los datos: lee los metadatos
// (nombre, unidad), pide el historial (request) y escucha lo nuevo (subscribe).
import './panel.css';
import { missionSol, solToDate } from './lightTime.js';

// Paleta categórica validada (contraste ≥3:1 y separación para daltonismo sobre el fondo del panel)
const COLORS = ['#338ced', '#e76624', '#00a888', '#d28e05'];
const SURFACE = '#1a120d';
const GRID = 'rgba(255, 226, 200, 0.10)';
const TEXT_2 = '#c4ab95';
const TEXT_3 = '#9a8371';
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

const num = (n, d) =>
  n.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−');

// Valor → trozos [número, unidad] para pintarlo grande con la unidad pequeña
function valueParts(meta, v) {
  if (meta.format === 'duracion') {
    const s = Math.round(v * 60);
    return [[String(Math.floor(s / 60)), 'min'], [String(s % 60).padStart(2, '0'), 's']];
  }
  return [[num(v, meta.decimals ?? 1), meta.unit]];
}
const valueText = (meta, v) => valueParts(meta, v).map(([n, u]) => (u === '°' ? n + u : `${n} ${u}`)).join(' ');
function shortValue(meta, v) {
  if (meta.format === 'duracion') return `${Math.round(v)} min`;
  const d = meta.decimals > 1 ? 0 : (meta.decimals ?? 0);
  return meta.unit === '°' ? `${num(v, d)}°` : `${num(v, d)} ${meta.unit}`;
}
const solDate = (sol) =>
  solToDate(sol).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

function el(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
}

// Gráfica de toda la misión: x = sol (0 → hoy), y = el dato
function createChart(canvas, tip, { color, meta }) {
  const ctx = canvas.getContext('2d');
  const PAD = { l: 1, r: 50, t: 6, b: 15 };
  let points = [];
  let hover = null;
  let w = 0, h = 0, dpr = 1;

  const geometry = () => {
    const xMax = Math.max(missionSol(), points.at(-1)?.sol ?? 1);
    let lo = Infinity, hi = -Infinity;
    for (const p of points) {
      if (p.valor < lo) lo = p.valor;
      if (p.valor > hi) hi = p.valor;
    }
    const pad = (hi - lo || 1) * 0.08;
    const x0 = PAD.l, x1 = w - PAD.r, y0 = PAD.t, y1 = h - PAD.b;
    return {
      lo, hi, xMax, x0, x1, y0, y1,
      X: (s) => x0 + (s / xMax) * (x1 - x0),
      Y: (v) => y1 - ((v - (lo - pad)) / (hi - lo + 2 * pad)) * (y1 - y0),
    };
  };

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!points.length || w === 0) return;
    const g = geometry();

    // Rejilla discreta en el mínimo y el máximo, con su etiqueta
    ctx.lineWidth = 1;
    ctx.strokeStyle = GRID;
    ctx.fillStyle = TEXT_3;
    ctx.font = `10px ${MONO}`;
    ctx.textBaseline = 'middle';
    for (const v of [g.lo, g.hi]) {
      const y = Math.round(g.Y(v)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(g.x0, y);
      ctx.lineTo(g.x1, y);
      ctx.stroke();
      ctx.fillText(shortValue(meta, v), g.x1 + 6, y);
    }
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('sol 0', g.x0, h - 3);
    ctx.textAlign = 'right';
    ctx.fillText(`hoy · sol ${Math.floor(g.xMax)}`, g.x1, h - 3);
    ctx.textAlign = 'left';

    // Línea y área de toda la misión
    const line = new Path2D();
    points.forEach((p, i) => (i ? line.lineTo(g.X(p.sol), g.Y(p.valor)) : line.moveTo(g.X(p.sol), g.Y(p.valor))));
    const last = points.at(-1);
    const area = new Path2D(line);
    area.lineTo(g.X(last.sol), g.y1);
    area.lineTo(g.X(points[0].sol), g.y1);
    area.closePath();
    const fill = ctx.createLinearGradient(0, g.y0, 0, g.y1);
    fill.addColorStop(0, color + '40');
    fill.addColorStop(1, color + '00');
    ctx.fillStyle = fill;
    ctx.fill(area);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke(line);

    const dot = (p) => {
      ctx.beginPath();
      ctx.arc(g.X(p.sol), g.Y(p.valor), 4, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = SURFACE;
      ctx.stroke();
    };

    // Cursor: línea vertical + punto del dato más cercano
    if (hover) {
      const x = Math.round(g.X(hover.sol)) + 0.5;
      ctx.strokeStyle = 'rgba(246, 232, 218, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, g.y0);
      ctx.lineTo(x, g.y1);
      ctx.stroke();
      dot(hover);
    }
    dot(last); // dónde está hoy
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    draw();
  }
  new ResizeObserver(resize).observe(canvas);

  canvas.addEventListener('pointermove', (e) => {
    if (!points.length) return;
    const g = geometry();
    const sol = ((e.offsetX - g.x0) / (g.x1 - g.x0)) * g.xMax;
    let a = 0, b = points.length - 1; // búsqueda binaria del sol más cercano
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (points[m].sol < sol) a = m;
      else b = m;
    }
    hover = Math.abs(points[a].sol - sol) < Math.abs(points[b].sol - sol) ? points[a] : points[b];
    tip.replaceChildren(`Sol ${Math.floor(hover.sol)} · ${solDate(hover.sol)}  `, el('b', null, valueText(meta, hover.valor)));
    tip.hidden = false;
    const half = tip.offsetWidth / 2;
    tip.style.left = `${Math.min(Math.max(g.X(hover.sol), half), w - half)}px`;
    draw();
  });
  canvas.addEventListener('pointerleave', () => {
    hover = null;
    tip.hidden = true;
    draw();
  });

  return {
    set(next) {
      points = next;
      draw();
    },
  };
}

export function createMissionControl(telemetry) {
  const state = { visible: true, ready: false, datos: {} };
  window.__mission = state; // para npm run check y para curiosear en la consola

  const root = el('aside', 'mc');
  root.setAttribute('aria-label', 'Control de misión');

  const bar = el('div', 'mc-bar');
  const clock = el('span', 'mc-clock');
  bar.append(
    el('b', null, 'Control de misión'),
    el('span', 'mc-hide-sm', 'Percy · Marte 2020'),
    clock,
    el('span', 'mc-spacer'),
    el('span', 'mc-live', 'En vivo'),
  );
  const hideHint = el('span', 'mc-hide-sm');
  hideHint.append(el('span', 'mc-key', 'T'), ' ocultar');
  bar.append(hideHint);

  const grid = el('div', 'mc-grid');
  root.append(bar, grid);
  document.body.appendChild(root);

  const tickClock = () => {
    const s = missionSol();
    const hours = (s % 1) * 24;
    const hh = String(Math.floor(hours)).padStart(2, '0');
    const mm = String(Math.floor((hours % 1) * 60)).padStart(2, '0');
    clock.textContent = `Sol ${Math.floor(s)} · ${hh}:${mm} en Jezero`;
  };
  tickClock();
  setInterval(tickClock, 1000);

  telemetry.objects.forEach((object, i) => {
    const key = object.identifier.key;
    const meta = telemetry.metadata(object).range;
    const provider = telemetry.providerOf(object);
    const color = COLORS[i % COLORS.length];

    const card = el('section', 'mc-card');
    card.dataset.key = key;
    card.dataset.status = 'cargando';
    card.style.setProperty('--c', color);
    const head = el('div', 'mc-head');
    head.append(el('span', 'mc-name', object.name), el('span', 'mc-unit', meta.unit));
    const value = el('div', 'mc-value', 'Enlazando…');
    const prov = el('div', 'mc-prov');
    const provName = provider.url ? el('a', null, provider.name) : el('span', null, provider.name);
    if (provider.url) Object.assign(provName, { href: provider.url, target: '_blank', rel: 'noopener' });
    const provExtra = el('span');
    prov.append(provName, provExtra);
    const chartBox = el('div', 'mc-chart');
    const canvas = el('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `Gráfica de ${object.name} en toda la misión`);
    const tip = el('div', 'mc-tip');
    tip.hidden = true;
    chartBox.append(canvas, tip);
    const text = el('p', 'mc-text');
    card.append(head, value, prov, chartBox, text);
    grid.append(card);

    const chart = createChart(canvas, tip, { color, meta });
    const info = (state.datos[key] = {
      nombre: object.name,
      unidad: meta.unit,
      proveedor: provider.name,
      estado: 'cargando',
      valor: null,
      texto: null,
      puntos: 0,
    });

    let history = null;
    const show = (latest, decode) => {
      const parts = valueParts(meta, latest.valor);
      const paint = (scramble) =>
        value.replaceChildren(
          ...parts.flatMap(([n, u]) => [
            scramble ? n.replace(/\d/g, () => Math.floor(Math.random() * 10)) : n,
            el('small', u === '°' ? 'mc-deg' : null, u),
            ' ',
          ]),
        );
      if (decode) {
        // efecto de "señal entrando": los dígitos bailan medio segundo
        let t = 0;
        const id = setInterval(() => {
          paint(true);
          if ((t += 40) >= 480) {
            clearInterval(id);
            paint(false);
          }
        }, 40);
      } else paint(false);
      text.textContent = object.explain(latest, history);
      Object.assign(info, { valor: latest.valor, texto: valueText(meta, latest.valor), sol: Math.floor(latest.sol) });
    };

    // Como Open MCT: primero suscribirse a lo nuevo, luego pedir el historial
    let lastPush = 0;
    telemetry.subscribe(object, (datum) => {
      if (!history) return;
      show(datum, false);
      if (datum.utc - lastPush > 60000) {
        history.push(datum);
        lastPush = datum.utc;
        chart.set(history);
        info.puntos = history.length;
      }
    });

    telemetry
      .request(object)
      .then((data) => {
        if (!data.length) throw new Error('el proveedor no devolvió datos');
        history = data;
        const latest = data.at(-1);
        lastPush = latest.utc ?? 0;
        card.dataset.status = info.estado = 'listo';
        info.puntos = data.length;
        provExtra.textContent = latest.utc ? ' · 1 dato por segundo' : ` · último dato: sol ${latest.sol}`;
        chart.set(data);
        show(latest, true);
        state.ready = Object.values(state.datos).every((d) => d.estado === 'listo');
      })
      .catch((err) => {
        card.dataset.status = info.estado = 'error';
        info.error = err.message;
        value.textContent = `Sin señal: ${err.message}`;
        console.warn(`Control de misión: no se pudo cargar "${object.name}":`, err);
      });
  });

  // Cuánta pantalla tapa el panel por abajo (main.js sube la vista 3D esa mitad)
  new ResizeObserver(() => {
    state.alto = root.offsetHeight + 16;
  }).observe(root);

  const setVisible = (v) => {
    state.visible = v;
    root.classList.toggle('mc--hidden', !v);
    root.inert = !v;
  };
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyT' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    setVisible(!state.visible);
  });

  return { root, state, setVisible };
}
