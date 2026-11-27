// npm run check — abre la página en Chrome invisible, guarda captura y lista errores de consola.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const URL = process.env.CHECK_URL || 'http://localhost:5173';
const OUT = 'screenshots/check.png';

try {
  await fetch(URL);
} catch {
  console.error(`❌ No hay servidor en ${URL}. Arráncalo con: npm run dev`);
  process.exit(2);
}

const browser = await chromium.launch({
  channel: 'chrome', // usa el Chrome instalado, sin descargar navegadores
  headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

const errors = [];
const warnings = [];
const logs = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
  else if (msg.type() === 'warning') warnings.push(msg.text());
  else if (msg.type() === 'log') logs.push(msg.text());
});
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));

await page.goto(URL, { waitUntil: 'load' });
await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 }).catch(() => {
  errors.push('La página no llegó a window.__ready en 30 s');
});
await page.waitForTimeout(2500);

// Control de misión: los 4 datos reales tienen que cargar con valores con sentido
const EXPECTED = {
  distancia: [0, 200], // km recorridos
  altura: [-5000, 1000], // m respecto al nivel de referencia de Marte
  inclinacion: [0, 45], // grados
  'tiempo-luz': [3, 23], // minutos (entre 3 y 22 según dónde estén los planetas)
};
await page.waitForFunction(() => window.__mission?.ready === true, null, { timeout: 20000 }).catch(() => {
  errors.push('El control de misión no terminó de cargar los 4 datos en 20 s');
});
const mission = await page.evaluate(() => window.__mission && JSON.parse(JSON.stringify(window.__mission)));
const datos = mission?.datos ?? {};
console.log('🛰️  Control de misión:');
for (const [key, [min, max]] of Object.entries(EXPECTED)) {
  const d = datos[key];
  if (!d) {
    errors.push(`Falta el dato "${key}" en el control de misión`);
    console.log(`  ❌ ${key}: no existe`);
    continue;
  }
  const ok = d.estado === 'listo' && Number.isFinite(d.valor) && d.valor >= min && d.valor <= max && d.puntos > 1;
  console.log(`  ${ok ? '✅' : '❌'} ${d.nombre}: ${d.texto ?? d.error ?? '—'} [${d.unidad}] · ${d.puntos} puntos · ${d.proveedor}`);
  if (!ok) errors.push(`Dato "${key}" no válido: ${JSON.stringify(d)}`);
}
// El tiempo de luz es en vivo: su valor tiene que cambiar solo
const luz0 = datos['tiempo-luz']?.valor;
await page.waitForTimeout(1500);
const luz1 = await page.evaluate(() => window.__mission?.datos['tiempo-luz']?.valor);
if (luz0 == null || luz0 === luz1) errors.push('El tiempo de luz no se actualizó en vivo');
else console.log('  ✅ Tiempo de luz actualizándose en vivo');

mkdirSync('screenshots', { recursive: true });
await page.screenshot({ path: OUT });

// La tecla T oculta y vuelve a mostrar el panel
const panelShown = () =>
  page.evaluate(() => {
    const el = document.querySelector('.mc');
    return !!el && window.__mission.visible && getComputedStyle(el).visibility === 'visible';
  });
await page.mouse.click(5, 5);
await page.keyboard.press('KeyT');
await page.waitForTimeout(600);
const hiddenOk = !(await panelShown());
console.log(`  ${hiddenOk ? '✅' : '❌'} T oculta el panel`);
if (!hiddenOk) errors.push('La tecla T no ocultó el control de misión');

// Prueba de manejo (con el panel oculto): avanza girando un poco y luego recto, para ver huellas y cámara
const DRIVE_OUT = 'screenshots/check-drive.png';
await page.keyboard.down('KeyW');
await page.keyboard.down('KeyA');
await page.waitForTimeout(1500);
await page.keyboard.up('KeyA');
await page.waitForTimeout(2500);
await page.keyboard.up('KeyW');
await page.waitForTimeout(1200);
await page.screenshot({ path: DRIVE_OUT });

await page.keyboard.press('KeyT');
await page.waitForTimeout(600);
const shownOk = await panelShown();
console.log(`  ${shownOk ? '✅' : '❌'} T lo vuelve a mostrar`);
if (!shownOk) errors.push('La tecla T no volvió a mostrar el control de misión');

// Cámaras de Percy: cada una tiene que abrir una foto real de Marte
const PHOTO_OUT = 'screenshots/check-photo.png';
console.log('📷 Cámaras de Percy:');
const cams = await page.$$eval('.cam-spot', (els) => els.map((e) => e.dataset.cam));
if (cams.length !== 4) errors.push(`Se esperaban 4 cámaras que brillan y hay ${cams.length}`);
for (const [i, cam] of cams.entries()) {
  await page.click(`.cam-spot[data-cam="${cam}"]`);
  const ok = await page
    .waitForFunction((c) => window.__photos.camara === c && window.__photos.cargada && window.__photos.revelada, cam, { timeout: 20000 })
    .then(() => true, () => false);
  const p = await page.evaluate(() => ({ ...window.__photos }));
  console.log(`  ${ok ? '✅' : '❌'} ${cam}: ${p.foto} · sol ${p.sol} · ${p.ancho ?? 0} px de ancho`);
  if (!ok) errors.push(`La cámara ${cam} no abrió una foto real`);
  if (i === 0) {
    await page.screenshot({ path: PHOTO_OUT });
    await page.keyboard.press('ArrowRight'); // flechas: otra foto de la misma cámara
    const next = await page
      .waitForFunction((id) => window.__photos.foto !== id && window.__photos.cargada, p.foto, { timeout: 20000 })
      .then(() => true, () => false);
    console.log(`  ${next ? '✅' : '❌'} → muestra otra foto de la misma cámara`);
    if (!next) errors.push('La flecha → no cambió de foto');
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  if (await page.evaluate(() => window.__photos.abierto)) errors.push('Esc no cerró el visor de fotos');
}
console.log(`📸 Foto abierta: ${PHOTO_OUT}`);
await browser.close();

if (logs.length) console.log('📝 Consola:\n' + logs.map((l) => '  ' + l.replace(/\n/g, '\n  ')).join('\n'));
console.log(`📸 Capturas: ${OUT}, ${DRIVE_OUT}`);
if (warnings.length) console.log(`⚠️  Avisos (${warnings.length}):\n` + warnings.map((w) => '  - ' + w).join('\n'));
if (errors.length) {
  console.log(`❌ Errores (${errors.length}):\n` + errors.map((e) => '  - ' + e).join('\n'));
  process.exit(1);
}
console.log('✅ Sin errores de consola');
