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
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
  else if (msg.type() === 'warning') warnings.push(msg.text());
});
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));

await page.goto(URL, { waitUntil: 'load' });
await page.waitForFunction(() => window.__ready === true, null, { timeout: 15000 }).catch(() => {
  errors.push('La página no llegó a window.__ready en 15 s');
});
await page.waitForTimeout(2500);

mkdirSync('screenshots', { recursive: true });
await page.screenshot({ path: OUT });
await browser.close();

console.log(`📸 Captura: ${OUT}`);
if (warnings.length) console.log(`⚠️  Avisos (${warnings.length}):\n` + warnings.map((w) => '  - ' + w).join('\n'));
if (errors.length) {
  console.log(`❌ Errores (${errors.length}):\n` + errors.map((e) => '  - ' + e).join('\n'));
  process.exit(1);
}
console.log('✅ Sin errores de consola');
