import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { groundAt as heightAt } from './terrain.js';

// Medidas reales de Perseverance (NASA): 3,0 m de largo, 2,7 m de ancho, 2,2 m de alto
export const ROVER_LENGTH = 3.0;

const CAMERA_PART = /cam|watson|lens/i;
const NOT_CAMERA = /cover|wiring|bracket/i;

export async function loadRover() {
  const draco = new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const gltf = await loader.loadAsync(`${import.meta.env.BASE_URL}models/perseverance.glb`);
  draco.dispose();

  const model = gltf.scene;
  model.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  // Escala a tamaño real: el eje Z del modelo es el largo (frente = +Z, brazo robótico)
  model.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  model.scale.multiplyScalar(ROVER_LENGTH / size.z);
  model.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  // Centrar en X/Z y apoyar las ruedas en y = 0
  model.position.set(-center.x, -box.min.y, -center.z);

  const finalSize = box.getSize(new THREE.Vector3());
  console.log(
    `🚙 Perseverance cargado a tamaño real: ${finalSize.z.toFixed(2)} m largo × ${finalSize.x.toFixed(2)} m ancho × ${finalSize.y.toFixed(2)} m alto`
  );

  // Ancho de vía de las ruedas (para las huellas)
  let wheelHalfTrack = finalSize.x / 2 - 0.25;
  let wheelBase = 2.0;
  const wheels = model.getObjectByName('Wheels_objs');
  if (wheels) {
    const wb = new THREE.Box3().setFromObject(wheels);
    const ws = wb.getSize(new THREE.Vector3());
    wheelHalfTrack = ws.x / 2 - 0.2;
    wheelBase = ws.z - 0.5;
  }

  // Piezas que son cámaras
  const cameraParts = [];
  model.traverse((o) => {
    if (o.name && CAMERA_PART.test(o.name) && !NOT_CAMERA.test(o.name)) cameraParts.push(o);
  });
  console.log('📷 Piezas del rover que son cámaras:\n' + cameraParts.map((o) => `  - ${o.name}`).join('\n'));

  const root = new THREE.Group();
  root.name = 'Perseverance';
  root.add(model);
  return { root, model, cameraParts, wheelHalfTrack, wheelBase, animations: gltf.animations };
}

// Teclado WASD (también flechas)
export function createKeyboard() {
  const keys = new Set();
  const map = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
  addEventListener('keydown', (e) => {
    if (map[e.code]) { keys.add(map[e.code]); e.preventDefault(); }
  });
  addEventListener('keyup', (e) => keys.delete(map[e.code]));
  addEventListener('blur', () => keys.clear());
  return keys;
}

// Física de conducción simple, apoyada en el terreno
export function createDriver(rover, { heading = 0, x = 0, z = 0 } = {}) {
  const state = { x, z, heading, speed: 0, distance: 0 };
  const MAX_SPEED = 3.0; // m/s (el real va a ~0,04 m/s; acelerado para que sea manejable)
  const ACCEL = 2.5;
  const TURN = 0.9; // rad/s
  const LIMIT = 320;

  const fwd = new THREE.Vector3();
  const up = new THREE.Vector3();
  const right = new THREE.Vector3();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pF = new THREE.Vector3(), pB = new THREE.Vector3(), pL = new THREE.Vector3(), pR = new THREE.Vector3();

  function pose(snap) {
    const fx = Math.sin(state.heading), fz = Math.cos(state.heading);
    const rx = fz, rz = -fx; // eje X local (perpendicular al rumbo)
    const halfL = 1.1, halfW = 1.0;
    const sample = (v, dx, dz) => v.set(state.x + dx, heightAt(state.x + dx, state.z + dz), state.z + dz);
    sample(pF, fx * halfL, fz * halfL);
    sample(pB, -fx * halfL, -fz * halfL);
    sample(pL, -rx * halfW, -rz * halfW);
    sample(pR, rx * halfW, rz * halfW);

    fwd.subVectors(pF, pB).normalize();
    right.subVectors(pR, pL).normalize(); // eje X local del modelo
    up.crossVectors(fwd, right).normalize(); // Z × X = Y
    right.crossVectors(up, fwd).normalize();
    m.makeBasis(right, up, fwd);
    q.setFromRotationMatrix(m);
    if (snap) rover.quaternion.copy(q);
    else rover.quaternion.slerp(q, 0.15);

    const y = Math.max(pF.y, pB.y, pL.y, pR.y, heightAt(state.x, state.z));
    const avg = (pF.y + pB.y + pL.y + pR.y) / 4;
    rover.position.set(state.x, THREE.MathUtils.lerp(avg, y, 0.5) - 0.02, state.z);
  }

  pose(true);

  return {
    state,
    update(dt, keys) {
      const throttle = (keys.has('f') ? 1 : 0) - (keys.has('b') ? 1 : 0);
      const steer = (keys.has('l') ? 1 : 0) - (keys.has('r') ? 1 : 0);
      const target = throttle * MAX_SPEED * (throttle < 0 ? 0.5 : 1);
      const rate = throttle === 0 ? ACCEL * 1.5 : ACCEL;
      state.speed += THREE.MathUtils.clamp(target - state.speed, -rate * dt, rate * dt);
      // Gira en el sitio o en marcha (Perseverance puede pivotar sobre sí mismo)
      const dir = state.speed < -0.05 ? -1 : 1;
      state.heading += steer * TURN * dt * dir;

      const step = state.speed * dt;
      state.x = THREE.MathUtils.clamp(state.x + Math.sin(state.heading) * step, -LIMIT, LIMIT);
      state.z = THREE.MathUtils.clamp(state.z + Math.cos(state.heading) * step, -LIMIT, LIMIT);
      state.distance += Math.abs(step) + Math.abs(steer) * TURN * dt * 0.6;
      pose(false);
    },
  };
}
