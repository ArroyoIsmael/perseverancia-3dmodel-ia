import * as THREE from 'three';
import { createNoise2D, makeRandom } from './noise.js';
import { heightAt } from './terrain.js';

// Roca: esfera deformada + cortes planos (aspecto fracturado) + color con polvo encima
function rockGeometry(seed, detail = 4) {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const n = createNoise2D(seed);
  const rand = makeRandom(seed * 13);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  // Planos de fractura aleatorios
  const cuts = Array.from({ length: 5 + Math.floor(rand() * 4) }, () => ({
    n: new THREE.Vector3(rand() - 0.5, rand() * 0.8, rand() - 0.5).normalize(),
    d: 0.55 + rand() * 0.3,
  }));

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    let k = 1 + n(v.x * 1.3 + v.z, v.y * 1.3) * 0.22;
    k += n(v.x * 4 + v.y, v.z * 4) * 0.07 + n(v.x * 11, v.z * 11 + v.y * 7) * 0.025;
    v.multiplyScalar(k);
    for (const c of cuts) {
      const dd = v.dot(c.n);
      if (dd > c.d) v.addScaledVector(c.n, (c.d - dd) * 0.9);
    }
    v.y *= 0.62;
    if (v.y < -0.18) v.y = -0.18 + (v.y + 0.18) * 0.25; // base aplanada (enterrada)
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();

  // Color por vértice: polvo rojizo en caras hacia arriba, vetas oscuras
  const nor = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const rockC = new THREE.Color('#ffffff');
  const dustC = new THREE.Color('#ffb98a');
  const darkC = new THREE.Color('#6a5a55');
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const up = THREE.MathUtils.smoothstep(nor.getY(i), 0.35, 0.9);
    const vein = THREE.MathUtils.smoothstep(n(pos.getX(i) * 6, pos.getZ(i) * 6 + pos.getY(i) * 9), 0.3, 0.7);
    c.copy(rockC).lerp(darkC, vein * 0.5).lerp(dustC, up * 0.65);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function scatter(inst, rand, { count, rMin, rMax, power, size, sink, hue, light }) {
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const r = Math.pow(rand(), power) * (rMax - rMin) + rMin;
    const a = rand() * Math.PI * 2;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const s = size(r);
    dummy.position.set(x, heightAt(x, z) - s * sink, z);
    dummy.rotation.set((rand() - 0.5) * 0.5, rand() * Math.PI * 2, (rand() - 0.5) * 0.5);
    dummy.scale.set(s * (0.75 + rand() * 0.6), s * (0.8 + rand() * 0.4), s * (0.75 + rand() * 0.6));
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    color.setHSL(hue + rand() * 0.025, 0.35 + rand() * 0.15, light + rand() * 0.1);
    inst.setColorAt(i, color);
  }
}

export function createRocks() {
  const group = new THREE.Group();
  const rand = makeRandom(99);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });

  // Rocas principales (4 variantes)
  [3, 11, 17, 29].forEach((seed) => {
    const inst = new THREE.InstancedMesh(rockGeometry(seed, 4), mat, 240);
    inst.castShadow = inst.receiveShadow = true;
    scatter(inst, rand, {
      count: 240, rMin: 3, rMax: 170, power: 1.6, sink: 0.12, hue: 0.045, light: 0.24,
      size: (r) => (r > 25 && rand() < 0.05 ? 1.2 + rand() * 1.8 : 0.07 + Math.pow(rand(), 3) * 0.55),
    });
    group.add(inst);
  });

  // Piedrecitas cerca de la cámara (grano del suelo)
  [41, 53].forEach((seed) => {
    const inst = new THREE.InstancedMesh(rockGeometry(seed, 1), mat, 2500);
    inst.receiveShadow = true;
    scatter(inst, rand, {
      count: 2500, rMin: 0.5, rMax: 45, power: 1.3, sink: 0.25, hue: 0.04, light: 0.22,
      size: () => 0.015 + Math.pow(rand(), 2) * 0.06,
    });
    group.add(inst);
  });

  return group;
}
