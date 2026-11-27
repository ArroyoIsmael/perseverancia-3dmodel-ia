import * as THREE from 'three';
import { groundAt as heightAt, normalAt } from './terrain.js';

// Textura de la banda de rodadura (galones como las ruedas de Perseverance)
function treadTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0.55)';
  g.fillRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(0,0,0,0.95)';
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(4, 44); g.lineTo(32, 22); g.lineTo(60, 44);
  g.stroke();
  // bordes suaves
  const fade = g.createLinearGradient(0, 0, 64, 0);
  fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(0.15, 'rgba(0,0,0,0)');
  fade.addColorStop(0.85, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Huellas: anillo de quads instanciados pegados al suelo
export function createTracks({ max = 6000, width = 0.42, length = 0.22 } = {}) {
  const geo = new THREE.PlaneGeometry(width, length);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    map: treadTexture(),
    color: '#3a170a',
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    roughness: 1,
    polygonOffset: true,
    polygonOffsetFactor: -4,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;

  let next = 0;
  let lastDist = 0;
  const dummy = new THREE.Object3D();
  const n = new THREE.Vector3();
  const qUp = new THREE.Quaternion();
  const qYaw = new THREE.Quaternion();
  const Y = new THREE.Vector3(0, 1, 0);

  function stamp(x, z, heading) {
    normalAt(x, z, n, 0.25);
    qUp.setFromUnitVectors(Y, n);
    qYaw.setFromAxisAngle(Y, heading);
    dummy.quaternion.multiplyQuaternions(qUp, qYaw);
    dummy.position.set(x, heightAt(x, z) + 0.02, z);
    dummy.updateMatrix();
    mesh.setMatrixAt(next, dummy.matrix);
    next = (next + 1) % max;
    mesh.count = Math.min(mesh.count + 1, max);
    mesh.instanceMatrix.needsUpdate = true;
  }

  return {
    mesh,
    // Deja una huella por cada fila de ruedas (izquierda y derecha) cada `length` metros
    update(state, halfTrack) {
      if (state.distance - lastDist < length * 0.9) return;
      lastDist = state.distance;
      const fx = Math.sin(state.heading), fz = Math.cos(state.heading);
      const rx = fz, rz = -fx;
      for (const side of [-1, 1]) {
        stamp(state.x + rx * halfTrack * side, state.z + rz * halfTrack * side, state.heading);
      }
    },
  };
}
