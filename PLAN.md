# Plan: Paisaje de Marte con Vite + Three.js

## Contexto
Carpeta vacía (solo CLAUDE.md). Base para la simulación 3D del Perseverance: primero un paisaje marciano cinematográfico, visible en vivo en el navegador de Cursor en < 2 min.

## Paso 0 — Guardar este plan como `PLAN.md` en la raíz del proyecto

## Paso 1 — Arranque rápido (< 2 min)
- `package.json` a mano (sin scaffolding interactivo): deps `three`, `vite`; devDep `playwright-core` (no descarga navegadores).
- `npm install` y `npx vite --host` en background (puerto 5173) **inmediatamente**.
- `index.html` + `src/main.js` mínimo: escena, cámara, suelo naranja, cielo caramelo y sol → ya se ve algo.

## Paso 2 — Paisaje "de película" (mejoras iterativas en `src/`)
- `terrain.js`: plano grande subdividido, desplazado con ruido (simplex propio) → dunas suaves + ondulación fina; color por vértice (ocres/óxidos).
- `rocks.js`: rocas con `IcosahedronGeometry` deformada, `InstancedMesh`, dispersas, que reciben/proyectan sombra.
- `sky.js`: cúpula con shader de gradiente caramelo → horizonte polvoriento, halo azulado alrededor del sol (atardecer marciano real), `FogExp2` color polvo.
- Luz: `DirectionalLight` cálida baja (tarde), `PCFSoftShadowMap`, `HemisphereLight` tenue; ACES tone mapping, sRGB.
- Lunas: Fobos (mayor, irregular) y Deimos (pequeña), esferas deformadas con emisión suave en el cielo.
- Polvo: `Points` flotando lentamente.
- `OrbitControls` con cámara baja a altura de rover.

## Paso 3 — `npm run check`
- `scripts/check.mjs`: `playwright-core` `chromium.launch({ channel: 'chrome', headless: true })` (usa tu Chrome instalado), abre `http://localhost:5173`, espera ~3 s, guarda `screenshots/check.png`, imprime errores de consola y `pageerror`; código de salida ≠ 0 si hay errores.
- Si no hay servidor corriendo, el script avisa.

## Verificación
Tras cada mejora grande: `npm run check`, leer la captura con Read, corregir errores/estética y repetir.
