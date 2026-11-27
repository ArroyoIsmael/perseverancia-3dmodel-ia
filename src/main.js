import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createTerrain, heightAt } from './terrain.js';
import { createRocks } from './rocks.js';
import { createSky, createMoons, HORIZON_COLOR } from './sky.js';
import { createDust } from './dust.js';
import { loadRover, createKeyboard, createDriver } from './rover.js';
import { createTracks } from './tracks.js';
import { createTelemetry } from './mission/telemetry.js';
import { nasaWaypointsPlugin } from './mission/nasaWaypoints.js';
import { lightTimePlugin } from './mission/lightTime.js';
import { createMissionControl } from './mission/panel.js';
import { createPhotoBooth } from './cameras/booth.js';

// Renderer
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(HORIZON_COLOR, 0.0065);

// Sol de tarde: bajo, para sombras largas
const sunDir = new THREE.Vector3(-0.75, 0.2, -0.62).normalize();
const sunAz = Math.atan2(sunDir.x, sunDir.z);

// Cámara: mirando hacia el sol (contraluz) con las lunas en cuadro
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 3000);
const viewAz = sunAz - 0.25;
const viewDir = new THREE.Vector3(Math.sin(viewAz), 0, Math.cos(viewAz));
const controls = new OrbitControls(camera, renderer.domElement);
const CAM_TARGET_H = 1.3;
controls.target.set(0, heightAt(0, 0) + CAM_TARGET_H, 0);
// detrás y a un lado del rover, a altura de persona
const camOffset = viewDir.clone().multiplyScalar(-8.5).add(new THREE.Vector3(viewDir.z, 0, -viewDir.x).multiplyScalar(3.5));
camera.position.copy(controls.target).add(camOffset);
camera.position.y = heightAt(camera.position.x, camera.position.z) + 2.6;
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.495;
controls.minDistance = 4;
controls.maxDistance = 80;

const sun = new THREE.DirectionalLight('#ffd6a8', 3.2);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.camera.left = -60;
sun.shadow.camera.right = 60;
sun.shadow.camera.top = 60;
sun.shadow.camera.bottom = -60;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 400;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
sun.shadow.radius = 4;
scene.add(sun, sun.target);

const updateSun = () => {
  sun.target.position.copy(controls.target);
  sun.position.copy(controls.target).addScaledVector(sunDir, 200);
};
updateSun();

scene.add(new THREE.HemisphereLight('#e8b48a', '#5a2c18', 0.9));

// Mundo
scene.add(createSky(sunDir));
scene.add(createMoons(sunDir));
scene.add(createTerrain());
scene.add(createRocks());
const dust = createDust();
scene.add(dust);
const tracks = createTracks();
scene.add(tracks.mesh);

// Rover
const keys = createKeyboard();
let rover = null;
let driver = null;
let photoBooth = null;
loadRover()
  .then((r) => {
    rover = r;
    scene.add(r.root);
    driver = createDriver(r.root, { heading: viewAz });
    driver.update(0, keys); // deja el rover en su sitio antes de medir sus cámaras
    photoBooth = createPhotoBooth({ parts: r.cameraParts, camera });
    window.__rover = { ...r, driver }; // acceso para depurar en la consola
    window.__ready = true;
  })
  .catch((err) => {
    console.error('No se pudo cargar el modelo del rover:', err);
    window.__ready = true;
  });

// Control de misión con datos reales de Percy (patrón Open MCT: objeto + metadatos + proveedor)
const telemetry = createTelemetry();
telemetry.install(nasaWaypointsPlugin());
telemetry.install(lightTimePlugin());
const mission = createMissionControl(telemetry);
let viewShift = 0; // px que sube la vista para que el panel no tape al rover

// Ayuda en pantalla
const hint = document.createElement('div');
hint.textContent = 'W/S avanzar · A/D girar · ratón: orbitar cámara · T: control de misión · clic en las cámaras que brillan: foto de Marte';
Object.assign(hint.style, {
  position: 'fixed', left: '16px', top: '14px', font: '13px/1.2 system-ui, sans-serif',
  color: '#fff4e6', background: 'rgba(60,25,10,0.35)', padding: '6px 10px', borderRadius: '6px',
  pointerEvents: 'none', letterSpacing: '0.02em',
});
document.body.appendChild(hint);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
const prevTarget = new THREE.Vector3();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);

  if (driver) {
    driver.update(dt, keys);
    tracks.update(driver.state, rover.wheelHalfTrack);
    // La cámara sigue al rover: desplaza objetivo y cámara lo mismo que el rover
    prevTarget.copy(controls.target);
    const p = rover.root.position;
    controls.target.lerp(new THREE.Vector3(p.x, p.y + CAM_TARGET_H, p.z), 0.12);
    camera.position.add(prevTarget.sub(controls.target).negate());
    // no dejar que la cámara se meta bajo el suelo
    const ground = heightAt(camera.position.x, camera.position.z) + 0.5;
    if (camera.position.y < ground) camera.position.y = ground;
  }

  // Con el panel abierto, centra la escena en el hueco que queda libre encima
  const shiftGoal = mission.state.visible ? (mission.state.alto ?? 0) / 2 : 0;
  viewShift += (shiftGoal - viewShift) * Math.min(1, dt * 6);
  if (viewShift > 0.5) camera.setViewOffset(innerWidth, innerHeight, 0, viewShift, innerWidth, innerHeight);
  else if (camera.view?.enabled) camera.clearViewOffset();

  controls.update();
  updateSun();
  dust.userData.update(dt, camera.position);
  renderer.render(scene, camera);
  photoBooth?.update(); // después de render: matrices de cámara y rover al día
});
