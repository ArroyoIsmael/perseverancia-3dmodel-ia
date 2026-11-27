# Lo que aprendimos en este curso

Un recorrido por todo lo que construimos con **Claude Code** para simular a Percy, el rover Perseverance, en Marte. Para cada pedido cuenta qué se hizo, con qué tecnología, qué agentes trabajaron y qué lección dejó.

---

## 1. El contexto: cómo trabaja Claude Code

| Concepto | Qué es | Cómo lo usamos |
|---|---|---|
| **CLAUDE.md** | Un archivo que Claude lee al empezar cada sesión; es la "memoria" del proyecto. | Le dijimos en un párrafo de qué trata el proyecto: una simulación 3D de Perseverance en Marte. |
| **Modo plan** (`/plan`) | Claude investiga y propone un plan antes de tocar archivos. Tú lo apruebas o lo corriges. | El paisaje de Marte se planificó primero y el plan quedó guardado en `PLAN.md`. |
| **Nivel de esfuerzo** (`/effort`) y **modo rápido** (`/fast`) | Cuánto razona Claude y a qué velocidad responde. | Trabajamos con esfuerzo alto para las partes difíciles. |
| **Status line** (`/statusline`) | La línea de estado de la terminal. | Muestra la carpeta, el modelo, el esfuerzo con emoji, una barra de contexto, una barra de presupuesto con su reinicio y un reloj. |
| **Comandos con `!`** | Ejecutan algo en tu terminal y el resultado entra en la conversación. | `! brew install jq`, que hacía falta para la status line. |
| **Contexto de la conversación** | Lo que Claude "recuerda" ahora mismo. Cuando se llena, se resume y el trabajo sigue. | La sesión fue larga: se resumió una vez y continuamos sin perder el hilo. |
| **Skills** | Paquetes de instrucciones para tareas concretas. | `dataviz` para que las gráficas del panel tuvieran colores validados contra el daltonismo. `artifact-design` para el mapa de Open MCT. |
| **Artifacts** | Páginas web privadas publicadas en claude.ai. | El mapa de Open MCT se publicó como artifact para leerlo y compartirlo. |
| **Permisos y confirmaciones** | Claude pide permiso antes de acciones delicadas: instalar, hacer push, borrar. | Instalamos solo lo necesario, no tocamos el repositorio de Open MCT y los commits se hicieron cuando los pediste. |

## 2. Los agentes que se construyeron y usaron

Un **subagente** es otro Claude al que se le encarga una tarea concreta. Trabaja con su propio contexto y devuelve solo el resultado, así la conversación principal no se llena de detalles.

| Agente | Tipo | Para qué | Qué devolvió |
|---|---|---|---|
| **Configurador de status line** | `statusline-setup` | Crear la línea de estado personalizada. | `~/.claude/statusline.sh` y la entrada en `~/.claude/settings.json`. |
| **Mapa de la arquitectura de Open MCT** | `Explore` (solo lectura) | Recorrer el núcleo y los plugins de Open MCT. | La clase `MCT` con sus APIs, los plugins como funciones `install(openmct)` y los objetos de dominio, todo con `archivo:línea`. |
| **El viaje de un dato de telemetría** | `Explore` (solo lectura) | Seguir un dato desde el proveedor hasta que se dibuja en la gráfica. | Los 8 pasos: generador → proveedor → `TelemetryAPI` → `PlotSeries` → `MctChart` → WebGL. |

**Lección:** los dos agentes de Open MCT trabajaron **en paralelo**, porque sus tareas eran independientes. Así se ahorra tiempo y cada uno se concentra en una pregunta. Después **verificamos su trabajo**: comprobamos las 41 referencias `archivo:línea` del mapa y abrimos 3 al azar. Un agente puede equivocarse, así que se confía en él pero se comprueba.

## 3. La tecnología

| Tecnología | Para qué |
|---|---|
| **Vite 6** | Servidor de desarrollo instantáneo y empaquetado. Su **proxy** integrado resolvió el CORS de la NASA sin instalar nada. |
| **Three.js 0.170** | El 3D. Usamos `WebGLRenderer` con tone mapping ACES, sombras suaves, `FogExp2`, `ShaderMaterial`, `InstancedMesh`, `OrbitControls`, `GLTFLoader` y `DRACOLoader`. |
| **Ruido simplex + fbm** | Terreno procedural: colinas, dunas, ondulaciones y detalle. |
| **playwright-core** | Revisar el juego con **el Chrome que ya tenías instalado** (`channel: 'chrome'`), sin descargar navegadores. |
| **Canvas 2D** | Las gráficas del control de misión, sin librerías. |
| **Web Audio API** | El clic del obturador, sintetizado en el navegador sin archivos de sonido. |
| **APIs de la NASA** | `M20_waypoints.json` con el historial de manejos, y `raw_images` con las fotos en bruto de las cámaras. |
| **Efemérides del JPL** | Elementos orbitales aproximados para calcular la distancia Tierra–Marte. |
| **Git + GitHub por SSH** | Control de versiones. El push por HTTPS daba error 403 y lo resolvimos con SSH. |

## 4. Lo que se hizo, pedido a pedido

### Pedido 1: preparar el entorno
- Creamos `CLAUDE.md`, la status line con su agente y el plan en `PLAN.md`.

### Pedido 2: el paisaje de Marte "de película"
- Proyecto Vite + Three.js armado a mano y servidor encendido en menos de 2 minutos.
- Terreno con dunas asimétricas y ondulaciones, y rocas con planos de fractura y polvo encima.
- Cielo con shader: degradado caramelo y el **halo azul alrededor del sol**, que es real en los atardeceres de Marte.
- Fobos con cráteres y surcos, y Deimos.
- **`npm run check`**: Chrome invisible, captura de pantalla y lista de errores de consola. Lo corrimos tras cada mejora, miramos la captura y corregimos.
- **Lección:** que la IA **se revise a sí misma** con una herramienta objetiva (capturas y consola) en lugar de suponer que todo salió bien.

### Pedido 3: el rover de verdad
- Descargamos el modelo GLB oficial de la NASA (comprimido con Draco) y lo escalamos a 3 m de largo.
- Manejo con WASD, con el rover inclinado según el terreno.
- Huellas de las ruedas con un `InstancedMesh` que reutiliza las marcas más antiguas.
- Cámara que sigue al rover.
- La consola lista las piezas del modelo que son cámaras: Mastcam_Z_cams, NavCams, hazcams, WATSON…
- **Errores corregidos:**
  - El rover salía al revés por un signo en la orientación.
  - Las huellas quedaban enterradas: el rover usaba una fórmula de altura distinta de la malla triangulada del suelo. La solución fue `groundAt`, que interpola exactamente como la malla.

### Pedido 4: entender Open MCT
- Clonamos el repositorio de la NASA en una carpeta temporal, **sin instalar nada ni modificarlo**.
- Dos agentes `Explore` en paralelo: uno para la arquitectura y otro para el viaje de un dato.
- Publicamos un artifact en español simple con dos diagramas de cajas y flechas (cada caja con su `archivo:línea`), las 5 piezas clave y la sección "Cómo conectamos Percy". Está en `docs/mapa-del-repo.html`.
- **Lo que aprendimos de Open MCT:**
  - Todo es un **plugin**.
  - Cada dato es un **objeto** con **metadatos** (nombre, unidad, cuál es el eje x y cuál el y).
  - Un **proveedor** sirve el historial (`request`) y lo nuevo (`subscribe`).
  - Las vistas no saben de dónde vienen los datos.

### Pedido 5: control de misión dentro del juego
- Copiamos el patrón de Open MCT en pequeño: `telemetry.js` con objetos, metadatos y proveedores, dos plugins que actúan como proveedores y un panel que hace de vista.
- 4 datos reales:
  - distancia (45,25 km), altura (−1936 m) e inclinación (7,3°), de la NASA;
  - tiempo de luz (unos 10 min), calculado en vivo.
- **Verificación de la ciencia:**
  - La fórmula da **11 min 22 s** para el día del aterrizaje, igual que la cifra publicada por la NASA.
  - Los soles de la misión calculados coinciden con la hora local del aterrizaje (15:54 en Jezero).
  - Las frases del panel se contrastaron con el JSON crudo.
- **Problemas reales de internet:**
  - La CDN de la NASA no siempre envía CORS. Lo resolvimos con el proxy de Vite.
  - Además bloquea a "HeadlessChrome". El proxy se presenta con un nombre genérico propio, sin hacerse pasar por un navegador.
- Detalles de juego: la tecla T, una vista 3D que sube para que el panel no tape al rover y un efecto de "señal entrando" en los números.

### Pedido 6: las cámaras toman fotos reales
- Cuatro puntos que brillan sobre las piezas-cámara del modelo y la siguen mientras el rover se mueve. Al pasar el ratón muestran su nombre.
- Al hacer clic: obturador, flash, "Recibiendo desde Marte…" y un revelado de arriba abajo con desenfoque que se aclara. Luego clic para ampliar, flechas para cambiar de foto y Esc para volver.
- **Curaduría humana con ayuda de la IA:**
  - Descargamos unas 190 fotos recientes, las vimos en hojas de contactos y después 20 finalistas en grande.
  - Descartamos el cielo vacío, el sol, la calibración, las fotos negras o en gris y las miniaturas.
- **Lección:** "mira antes de escoger". Un filtro automático no distingue una roca espectacular de una foto de calibración.

### Pedido 7: publicar
- Commit y push a `main` en GitHub, con el README y este documento.

## 5. Lecciones generales

1. **Pide resultados verificables.** "Listo cuando…" y `npm run check` convierten "creo que funciona" en "está comprobado".
2. **Mira la captura, no solo el código.** Varios fallos solo se veían en la imagen: huellas enterradas, rocas demasiado oscuras, puntos de cámara encimados, el panel tapando las ruedas.
3. **Divide y delega.** Para preguntas independientes, usa subagentes en paralelo, y luego verifica lo que devuelven.
4. **Pon restricciones claras.** "No instales nada", "no cambies su repo" o "sin fotos, son del acto 3" guiaron cada decisión.
5. **Los datos reales tienen sorpresas** (CORS, bloqueos, retrasos de publicación). Se resuelven y además **se cuentan con honestidad**: por ejemplo, el último dato de la NASA es del sol 2022 y las fotos tienen semanas.
6. **Contrasta con una fuente externa.** El 11 min 22 s del aterrizaje validó toda la fórmula del tiempo de luz.
7. **Itera en pasos pequeños.** Primero algo visible en 2 minutos y luego mejoras, cada una revisada.
