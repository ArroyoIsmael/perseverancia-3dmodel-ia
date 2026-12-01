# Perseverancia: Percy en Marte, en 3D

Una simulación 3D en el navegador del rover **Perseverance** de la NASA ("Percy") sobre un paisaje de Marte, con datos reales de la misión y fotos reales tomadas por sus cámaras.

Hecha con **Vite** y **Three.js**, sin frameworks.

## Qué hace

- **Paisaje de Marte de película.** Dunas y ondulaciones procedurales, rocas, cielo color caramelo con el halo azul del atardecer marciano, sol bajo con sombras suaves, polvo flotando y las dos lunas, Fobos y Deimos.
- **El rover de verdad.**
  - Es el modelo 3D oficial de la NASA, a tamaño real (3 m de largo).
  - Se maneja con el teclado.
  - Se inclina según el terreno y deja huellas.
  - La cámara lo sigue.
- **Control de misión.** Un panel en la parte de abajo con 4 datos reales, cada uno con su valor, una gráfica de toda la misión y una frase que explica qué significa:
  - **Distancia recorrida**, **altura del terreno** e **inclinación**, del historial de manejos de la NASA (`M20_waypoints.json`).
  - **Tiempo de luz Tierra–Marte**, calculado en vivo con las órbitas aproximadas del JPL.

  Sigue el patrón de Open MCT, el software de control de misión de la NASA: cada dato tiene nombre, unidad y proveedor.
- **Fotos reales de Marte.** Cuatro cámaras brillan sobre el modelo: Mastcam-Z, Navcam, Hazcam delantera y WATSON. Al hacer clic sobre una:
  - suena el obturador, salta el flash y una foto real de esa cámara se revela poco a poco;
  - cada foto dice la cámara, el sol y hace cuántos días se tomó.

## Controles

| Tecla / acción | Qué hace |
|---|---|
| `W` / `S` (o ↑ / ↓) | Avanzar / retroceder |
| `A` / `D` (o ← / →) | Girar |
| Ratón | Orbitar y acercar la cámara |
| `T` | Mostrar / ocultar el control de misión |
| Clic en una cámara que brilla | Tomar una foto de Marte |
| Clic en la foto | Ampliarla |
| ← / → con una foto abierta | Ver más fotos de esa cámara |
| `Esc` | Volver al juego |

## Instalación

Requisitos:
- **Node.js 18 o superior**.
- **Google Chrome**, solo para `npm run check`.

```bash
git clone git@github.com:ArroyoIsmael/perseverancia-3dmodel-ia.git
cd perseverancia-3dmodel-ia
npm install
npm run dev
```

Abre <http://localhost:5173>.

### Scripts

| Comando | Para qué |
|---|---|
| `npm run dev` | Servidor de desarrollo con recarga en vivo |
| `npm run check` | Abre el juego en un Chrome invisible y lo revisa (ver abajo) |
| `npm run build` | Genera la versión de producción en `dist/` |
| `npm run preview` | Sirve la versión de `dist/` |

### `npm run check`

Usa `playwright-core` con **tu Chrome instalado**, así que no descarga navegadores. El servidor (`npm run dev`) tiene que estar encendido. El script:

1. Abre la página, espera a que cargue el rover y guarda `screenshots/check.png`.
2. Confirma que los 4 datos del control de misión cargaron con valores con sentido y que el tiempo de luz cambia en vivo.
3. Prueba que `T` oculta el panel y lo vuelve a mostrar.
4. Hace una prueba de manejo y guarda `screenshots/check-drive.png`.
5. Hace clic en cada cámara, espera a que se revele una foto real y guarda `screenshots/check-photo.png`.
6. Lista los mensajes de la consola y **falla si hay algún error**.

## Datos reales y conexión a internet

Los datos de manejos y las fotos se piden a `mars.nasa.gov` en vivo. La CDN de la NASA no siempre envía cabeceras CORS y bloquea a los navegadores sin ventana. Por eso el juego no los pide directamente: usa el **proxy incluido en Vite** (`vite.config.js`), que los descarga bajo la ruta `/nasa/...`.

Consecuencias:
- Funciona con `npm run dev` y `npm run preview`.
- En **GitHub Pages** (sin proxy) el workflow `.github/workflows/deploy.yml` descarga una copia del historial de manejos antes de construir (en cada push a `main` y una vez al día), y las fotos se cargan directo de la NASA. Para activarlo: *Settings → Pages → Source: GitHub Actions*.
- Sin internet, el paisaje y el rover funcionan, pero el panel muestra «Sin señal» en los datos de la NASA.

Las fotos están **escogidas a mano**, mirándolas una a una, en `src/cameras/photos.json`. No se actualizan solas.

## Estructura

```
index.html
vite.config.js            proxy /nasa → mars.nasa.gov
src/
  main.js                 escena, luces, cámara, bucle principal
  noise.js                ruido simplex y fbm
  terrain.js              dunas, altura exacta del suelo, textura de grano
  rocks.js                rocas y piedrecitas instanciadas
  sky.js                  cielo con shader, Fobos y Deimos
  dust.js                 partículas de polvo
  rover.js                carga del modelo (Draco), teclado, manejo sobre el terreno
  tracks.js               huellas de las ruedas
  mission/                control de misión (patrón Open MCT)
    telemetry.js          objetos, metadatos y proveedores
    nasaWaypoints.js      proveedor: historial de manejos de la NASA
    lightTime.js          proveedor: efemérides, tiempo de luz y soles de la misión
    panel.js, panel.css   la vista: tarjetas, gráficas y tecla T
  cameras/                cámaras que brillan y visor de fotos
    booth.js, booth.css
    photos.json           20 fotos reales escogidas (5 por cámara)
public/
  models/perseverance.glb modelo oficial de la NASA (comprimido con Draco)
  draco/                  decodificador Draco
scripts/check.mjs         revisión automática con Chrome invisible
docs/mapa-del-repo.html   explicación de cómo funciona Open MCT
```

## Créditos

- Modelo 3D de Perseverance: [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources).
- Fotos: NASA/JPL-Caltech (Mastcam-Z: NASA/JPL-Caltech/ASU), de la [API de imágenes en bruto de Mars 2020](https://mars.nasa.gov/mars2020/multimedia/raw-images/).
- Historial de manejos: mapa MMGIS de la misión M20 de la NASA.
- Órbitas: elementos keplerianos aproximados del [JPL](https://ssd.jpl.nasa.gov/planets/approx_pos.html).
- Patrón de telemetría inspirado en [Open MCT](https://github.com/nasa/openmct).
