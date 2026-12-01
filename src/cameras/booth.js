// Las cámaras de Percy toman fotos reales de Marte.
// Cuatro puntos brillan sobre las piezas-cámara del modelo; al hacer clic: obturador, flash,
// y una foto real de esa cámara (API de imágenes en bruto de la NASA) se revela poco a poco.
// Las fotos están escogidas a mano mirándolas una a una (photos.json): a color, con suelo,
// rocas, horizonte o el brazo; sin cielo vacío, sol, calibración ni miniaturas.
import * as THREE from 'three';
import './booth.css';
import PHOTOS from './photos.json';

const CAMERAS = [
  { key: 'MCZ_LEFT', part: 'Mastcam_Z_cams', name: 'Mastcam-Z', what: 'Los ojos a color de Percy, con zoom' },
  { key: 'NAVCAM_LEFT', part: 'NavCams', name: 'Navcam', what: 'Mira el camino para navegar' },
  { key: 'FRONT_HAZCAM_LEFT_A', part: 'hazcams_front', name: 'Hazcam delantera', what: 'Vigila peligros frente a las ruedas' },
  { key: 'SHERLOC_WATSON', part: 'WATSON', name: 'WATSON', what: 'Lupa en el brazo: rocas de muy cerca' },
];

const el = (tag, className, text) => {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
};

const daysAgo = (iso) => {
  const d = Math.floor((Date.now() - Date.parse(iso)) / 86400000);
  return d <= 0 ? 'hoy' : d === 1 ? 'hace 1 día' : `hace ${d} días`;
};

// Clic de obturador sintetizado (sin archivos de audio)
let audio;
function shutterSound() {
  try {
    audio ??= new AudioContext();
    const t = audio.currentTime;
    for (const [at, len, gain] of [[0, 0.03, 0.5], [0.09, 0.045, 0.35]]) {
      const buf = audio.createBuffer(1, Math.ceil(audio.sampleRate * len), audio.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
      const src = audio.createBufferSource();
      const g = audio.createGain();
      const f = audio.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 2600;
      g.gain.value = gain;
      src.buffer = buf;
      src.connect(f).connect(g).connect(audio.destination);
      src.start(t + at);
    }
  } catch {
    /* sin audio no pasa nada */
  }
}

function createViewer(state) {
  const root = el('div', 'pv');
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Foto de Marte');
  const shutter = el('div', 'pv-shutter');
  const flash = el('div', 'pv-flash');
  const card = el('div', 'pv-card');
  const frame = el('div', 'pv-frame');
  const img = el('img');
  img.alt = '';
  const scan = el('div', 'pv-scanline');
  const status = el('div', 'pv-status');
  const prev = el('button', 'pv-nav pv-prev', '‹');
  const next = el('button', 'pv-nav pv-next', '›');
  prev.setAttribute('aria-label', 'Foto anterior');
  next.setAttribute('aria-label', 'Foto siguiente');
  frame.append(img, scan, status, prev, next);
  const caption = el('div', 'pv-caption');
  const camName = el('span', 'pv-cam');
  const when = el('span', 'pv-when');
  const count = el('span', 'pv-count');
  const credit = el('span', 'pv-credit');
  const keys = el('div', 'pv-keys');
  keys.innerHTML = 'Clic en la foto: ampliar · <kbd>←</kbd> <kbd>→</kbd> más fotos de esta cámara · <kbd>Esc</kbd> volver al juego';
  caption.append(camName, when, count, credit, keys);
  card.append(frame, caption);
  root.append(card, shutter, flash);
  document.body.appendChild(root);

  let cam = null;
  let index = 0;
  let token = 0;

  function show(i, { fire }) {
    const list = PHOTOS[cam.key];
    index = (i + list.length) % list.length;
    const photo = list[index];
    const my = ++token;
    Object.assign(state, { camara: cam.key, foto: photo.id, sol: photo.sol, cargada: false, revelada: false });

    camName.textContent = `📷 ${cam.name}`;
    when.textContent = `Sol ${photo.sol} · ${daysAgo(photo.tomada)}`;
    count.textContent = `${index + 1}/${list.length}`;
    const link = el('a', null, photo.credito);
    Object.assign(link, { href: photo.pagina, target: '_blank', rel: 'noopener', title: photo.id });
    credit.replaceChildren(link);
    img.alt = `Foto real de Marte tomada por ${cam.name} en el sol ${photo.sol}`;

    if (fire) {
      root.classList.remove('is-firing');
      void root.offsetWidth; // reinicia la animación
      root.classList.add('is-firing');
      shutterSound();
    }
    img.classList.remove('is-revealing');
    frame.classList.remove('is-revealing');
    img.style.visibility = 'hidden';
    status.hidden = false;
    status.innerHTML = `<div>Recibiendo desde Marte<span>…</span><br><small>${cam.name} · sol ${photo.sol}</small></div>`;

    // Un <img> no necesita CORS: fuera de desarrollo se carga directo de la NASA
    img.src = import.meta.env.DEV ? photo.url : photo.url.replace(/^\/nasa/, 'https://mars.nasa.gov');
    img
      .decode()
      .then(() => {
        if (my !== token) return;
        status.hidden = true;
        img.style.visibility = '';
        void img.offsetWidth;
        img.classList.add('is-revealing');
        frame.classList.add('is-revealing');
        state.cargada = img.naturalWidth > 0;
        state.ancho = img.naturalWidth;
        setTimeout(() => my === token && (state.revelada = true), 3200);
      })
      .catch(() => {
        if (my !== token) return;
        status.innerHTML = '<div>Sin señal de Marte 📡<br><small>No se pudo descargar la foto. Prueba con → u otra cámara.</small></div>';
        console.warn(`No se pudo cargar la foto ${photo.id}`);
      });
  }

  function open(camera) {
    cam = camera;
    root.classList.remove('is-zoomed');
    root.hidden = false;
    requestAnimationFrame(() => root.classList.add('is-open'));
    state.abierto = true;
    show(0, { fire: true });
  }
  function close() {
    token++;
    root.classList.remove('is-open', 'is-firing', 'is-zoomed');
    root.hidden = true;
    img.removeAttribute('src');
    state.abierto = false;
  }

  frame.addEventListener('click', () => root.classList.toggle('is-zoomed'));
  prev.addEventListener('click', (e) => (e.stopPropagation(), show(index - 1, { fire: false })));
  next.addEventListener('click', (e) => (e.stopPropagation(), show(index + 1, { fire: false })));
  root.addEventListener('click', (e) => e.target === root && close());

  // Mientras el visor está abierto, las teclas son suyas (las flechas no mueven el rover)
  window.addEventListener(
    'keydown',
    (e) => {
      if (root.hidden) return;
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') show(index + 1, { fire: false });
      else if (e.key === 'ArrowLeft') show(index - 1, { fire: false });
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );
  window.addEventListener('keyup', (e) => !root.hidden && e.stopImmediatePropagation(), true);

  return { open, close };
}

export function createPhotoBooth({ parts, camera }) {
  const state = { abierto: false, camara: null, foto: null, cargada: false, revelada: false };
  window.__photos = state; // para npm run check
  const viewer = createViewer(state);

  const v = new THREE.Vector3();
  const box = new THREE.Box3();
  const spots = [];
  for (const cam of CAMERAS) {
    const part = parts.find((p) => p.name === cam.part);
    if (!part) {
      console.warn(`No encontré la pieza ${cam.part} en el modelo`);
      continue;
    }
    // centro de la pieza, guardado en sus coordenadas locales para seguirla cuando el rover se mueve
    part.updateWorldMatrix(true, true);
    const center = part.worldToLocal(box.setFromObject(part).getCenter(new THREE.Vector3()));
    const btn = el('button', 'cam-spot');
    btn.dataset.cam = cam.key;
    btn.setAttribute('aria-label', `${cam.name}: tomar una foto real de Marte`);
    const label = el('span', 'cam-label', cam.name);
    label.append(el('small', null, cam.what));
    btn.append(label);
    btn.addEventListener('click', () => viewer.open(cam));
    document.body.appendChild(btn);
    spots.push({ btn, part, center });
  }

  return {
    // cada fotograma: proyecta cada cámara del modelo a la pantalla
    update() {
      for (const s of spots) {
        s.part.localToWorld(v.copy(s.center)).project(camera);
        s.visible = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05;
        s.x = ((v.x + 1) / 2) * innerWidth;
        s.y = ((1 - v.y) / 2) * innerHeight;
      }
      // Mastcam-Z y Navcam están juntas en la cabeza del mástil: si dos puntos se pisan, se apartan
      const MIN = 34;
      for (let it = 0; it < 4; it++) {
        for (const a of spots) {
          for (const b of spots) {
            if (a === b || !a.visible || !b.visible) continue;
            let dx = b.x - a.x, dy = b.y - a.y;
            const d = Math.hypot(dx, dy);
            if (d >= MIN) continue;
            if (d < 0.01) (dx = 1), (dy = 0);
            const push = (MIN - d) / 2 / Math.max(d, 1);
            a.x -= dx * push; a.y -= dy * push;
            b.x += dx * push; b.y += dy * push;
          }
        }
      }
      for (const s of spots) {
        s.btn.hidden = !s.visible;
        if (s.visible) s.btn.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
      }
    },
  };
}
