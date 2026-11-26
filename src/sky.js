import * as THREE from 'three';
import { createNoise2D, makeRandom } from './noise.js';

export const HORIZON_COLOR = new THREE.Color('#d8a273');

// Cúpula de cielo: caramelo arriba, horizonte polvoriento, halo azulado alrededor del sol
export function createSky(sunDir) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      sunDir: { value: sunDir.clone().normalize() },
      zenith: { value: new THREE.Color('#9a6040') },
      mid: { value: new THREE.Color('#c98a58') },
      horizon: { value: HORIZON_COLOR.clone() },
      halo: { value: new THREE.Color('#bfd0d8') },
      sunCol: { value: new THREE.Color('#fff4e0') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 sunDir, zenith, mid, horizon, halo, sunCol;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.1, 1.0);
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.25, h));
        col = mix(col, zenith, smoothstep(0.25, 1.0, h));
        float s = max(dot(d, sunDir), 0.0);
        // halo azul (dispersión del polvo marciano) y brillo cálido amplio
        col = mix(col, halo, pow(s, 90.0) * 0.7 + pow(s, 20.0) * 0.18);
        col += vec3(1.0, 0.65, 0.35) * pow(s, 5.0) * 0.16;
        // disco solar (más pequeño que en la Tierra)
        col = mix(col, sunCol, smoothstep(0.9993, 0.9997, s));
        // calima en el horizonte
        col = mix(col, horizon * 1.05, (1.0 - smoothstep(-0.02, 0.08, d.y)) * 0.6);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), mat);
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  return sky;
}

function moonGeometry(seed, lumpiness, { craterCount = 30, bigCrater = false, grooves = false } = {}) {
  const geo = new THREE.IcosahedronGeometry(1, 6);
  const n = createNoise2D(seed);
  const pos = geo.attributes.position;
  const rand = makeRandom(seed * 7);
  const v = new THREE.Vector3();

  // Cráteres: el primero grande (como Stickney en Fobos)
  const craters = Array.from({ length: craterCount }, (_, i) => ({
    c: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(),
    r: i === 0 && bigCrater ? 0.55 : 0.06 + Math.pow(rand(), 2.5) * 0.28,
  }));
  const shade = new Float32Array(pos.count);

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    let k = 1 + n(v.x * 1.2, v.y * 1.2 + v.z) * lumpiness + n(v.x * 5, v.z * 5) * 0.04;
    let dark = 0;
    for (const cr of craters) {
      const ang = Math.acos(THREE.MathUtils.clamp(v.dot(cr.c), -1, 1));
      const t = ang / cr.r;
      if (t < 1) { k -= (1 - t * t) * cr.r * 0.35; dark += (1 - t) * 0.5; }
      else if (t < 1.35) k += (1 - Math.abs(t - 1.12) / 0.23) * cr.r * 0.08; // borde elevado
    }
    if (grooves) k += Math.sin(v.y * 38 + v.z * 10) * 0.006; // surcos de Fobos
    v.multiplyScalar(k);
    v.x *= 1.25; // forma de patata
    pos.setXYZ(i, v.x, v.y, v.z);
    shade[i] = Math.min(dark, 0.6);
  }
  geo.computeVertexNormals();

  const colors = new Float32Array(pos.count * 3);
  const base = new THREE.Color('#ffffff');
  const dark = new THREE.Color('#6d625a');
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    c.copy(base).lerp(dark, shade[i] + (n(pos.getX(i) * 3, pos.getZ(i) * 3) + 1) * 0.12);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

// Fobos (más grande y cercana) y Deimos (diminuta)
export function createMoons(sunDir) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: '#b5a596',
    vertexColors: true,
    roughness: 1,
    fog: false,
    emissive: '#6b5444',
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.72, // se funden un poco con la calima
  });
  const place = (mesh, azimuth, elevation, dist) => {
    mesh.position.setFromSphericalCoords(dist, Math.PI / 2 - elevation, azimuth);
    group.add(mesh);
  };
  const phobos = new THREE.Mesh(moonGeometry(5, 0.18, { craterCount: 40, bigCrater: true, grooves: true }), mat);
  phobos.scale.setScalar(20);
  phobos.rotation.set(0.4, 1.2, 0.2);
  place(phobos, Math.atan2(sunDir.x, sunDir.z) - 0.72, 0.24, 900);

  const deimos = new THREE.Mesh(moonGeometry(8, 0.1, { craterCount: 15 }), mat);
  deimos.scale.setScalar(7);
  place(deimos, Math.atan2(sunDir.x, sunDir.z) - 0.5, 0.33, 900);

  group.userData = { phobos, deimos };
  return group;
}
