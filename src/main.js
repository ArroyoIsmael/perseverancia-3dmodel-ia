import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createTerrain, heightAt } from './terrain.js';
import { createRocks } from './rocks.js';
import { createSky, createMoons, HORIZON_COLOR } from './sky.js';
import { createDust } from './dust.js';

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

// Cámara a altura de rover, mirando hacia el sol (contraluz) con las lunas en cuadro
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 3000);
const viewAz = sunAz - 0.25;
const viewDir = new THREE.Vector3(Math.sin(viewAz), 0, Math.cos(viewAz));
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, heightAt(0, 0) + 1.6, 0);
camera.position.copy(controls.target).addScaledVector(viewDir, -16);
camera.position.y = heightAt(camera.position.x, camera.position.z) + 2.4;
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.495;
controls.minDistance = 2;
controls.maxDistance = 120;

const sun = new THREE.DirectionalLight('#ffd6a8', 3.2);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.camera.left = -70;
sun.shadow.camera.right = 70;
sun.shadow.camera.top = 70;
sun.shadow.camera.bottom = -70;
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

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  controls.update();
  updateSun();
  dust.userData.update(dt, camera.position);
  renderer.render(scene, camera);
});

window.__ready = true; // usado por npm run check
