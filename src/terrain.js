import * as THREE from 'three';
import { createNoise2D, fbm } from './noise.js';

const noise = createNoise2D(7);
const noiseB = createNoise2D(21);

// Altura del terreno en (x, z). Exportada para apoyar rocas (y luego el rover).
export function heightAt(x, z) {
  // Colinas lejanas y amplias
  const hills = fbm(noise, x * 0.004, z * 0.004, 4) * 14;

  // Dunas: crestas asimétricas a lo largo de una dirección de viento, deformadas con ruido
  const warp = fbm(noiseB, x * 0.01, z * 0.01, 3) * 18;
  const u = x * 0.8 + z * 0.6 + warp;
  const phase = (u * 0.06) % 1;
  const p = phase < 0 ? phase + 1 : phase;
  const ridge = p < 0.7 ? p / 0.7 : (1 - p) / 0.3; // pendiente suave + cara de avalancha
  const duneMask = THREE.MathUtils.smoothstep(fbm(noise, x * 0.006 + 40, z * 0.006, 3), -0.2, 0.4);
  const dunes = Math.pow(ridge, 1.6) * 3.2 * duneMask;

  // Ondulitas de arena
  const ripples = Math.sin((x * 0.6 - z * 0.8) * 1.6 + noiseB(x * 0.05, z * 0.05) * 3) * 0.04;

  // Detalle fino
  const detail = fbm(noiseB, x * 0.08, z * 0.08, 3) * 0.25;

  // Zona central más llana (para el rover)
  const d = Math.hypot(x, z);
  const flatten = THREE.MathUtils.smoothstep(d, 6, 40);

  return (hills + dunes) * flatten + ripples + detail;
}

const TERRAIN_SIZE = 700;
const TERRAIN_SEGMENTS = 320;

// Altura exacta de la superficie dibujada (interpola el triángulo de la malla, igual que PlaneGeometry)
export function groundAt(x, z) {
  const s = TERRAIN_SIZE / TERRAIN_SEGMENTS;
  const half = TERRAIN_SIZE / 2;
  const gx = (x + half) / s, gz = (z + half) / s;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz;
  const x0 = ix * s - half, z0 = iz * s - half;
  const hb = heightAt(x0, z0 + s), hd = heightAt(x0 + s, z0);
  if (fx + fz <= 1) {
    const ha = heightAt(x0, z0);
    return ha + (hd - ha) * fx + (hb - ha) * fz;
  }
  const hc = heightAt(x0 + s, z0 + s);
  return hc + (hb - hc) * (1 - fx) + (hd - hc) * (1 - fz);
}

// Normal del terreno por diferencias finitas
export function normalAt(x, z, target = new THREE.Vector3(), e = 0.5) {
  const hx = heightAt(x + e, z) - heightAt(x - e, z);
  const hz = heightAt(x, z + e) - heightAt(x, z - e);
  return target.set(-hx, 2 * e, -hz).normalize();
}

// Textura de grano de arena (ruido + ondulitas) que se repite, usada como bumpMap
function grainTexture(size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const n = createNoise2D(77);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2, w = (y / size) * Math.PI * 2;
      // ruido periódico (muestreado en un toro) para que la textura sea tileable
      const p = (a, b, f) => n(Math.cos(a) * f + Math.sin(b) * f * 0.7, Math.sin(a) * f + Math.cos(b) * f);
      const ripple = Math.sin(u * 12 + w * 4 + p(u, w, 1.5) * 2.5) * 0.5 + 0.5;
      const v = ripple * 0.45 + (p(u, w, 6) * 0.5 + 0.5) * 0.25 + Math.random() * 0.3;
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v * 255;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(220, 220);
  tex.anisotropy = 8;
  return tex;
}

export function createTerrain(size = TERRAIN_SIZE, segments = TERRAIN_SEGMENTS) {
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cSand = new THREE.Color('#c27a48');
  const cDust = new THREE.Color('#d9a070');
  const cDark = new THREE.Color('#7a3f22');
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);

    const n = fbm(noise, x * 0.03 + 100, z * 0.03, 3);
    c.copy(cSand).lerp(cDark, THREE.MathUtils.clamp(0.35 - n * 0.8, 0, 1) * 0.6);
    c.lerp(cDust, THREE.MathUtils.clamp(h * 0.08, 0, 0.5));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.97,
    metalness: 0,
    bumpMap: grainTexture(),
    bumpScale: 0.8,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}
