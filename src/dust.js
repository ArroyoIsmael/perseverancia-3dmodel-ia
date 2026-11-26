import * as THREE from 'three';

// Partículas de polvo flotando alrededor de la cámara
export function createDust(count = 2500, range = 60) {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * range;
    positions[i * 3 + 1] = Math.random() * 12;
    positions[i * 3 + 2] = (Math.random() - 0.5) * range;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  // textura circular suave
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,220,180,1)');
  grd.addColorStop(1, 'rgba(255,220,180,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 32, 32);

  const mat = new THREE.PointsMaterial({
    size: 0.08,
    map: new THREE.CanvasTexture(c),
    color: '#f0c49a',
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  const wind = new THREE.Vector3(1.2, 0.05, 0.6);
  points.userData.update = (dt, center) => {
    const p = geo.attributes.position;
    const half = range / 2;
    for (let i = 0; i < count; i++) {
      let x = p.getX(i) + wind.x * dt;
      let y = p.getY(i) + Math.sin(i + x * 0.3) * 0.15 * dt;
      let z = p.getZ(i) + wind.z * dt;
      // mantener la caja centrada en la cámara
      if (x - center.x > half) x -= range;
      if (x - center.x < -half) x += range;
      if (z - center.z > half) z -= range;
      if (z - center.z < -half) z += range;
      if (y > 12) y = 0; if (y < 0) y = 12;
      p.setXYZ(i, x, y, z);
    }
    p.needsUpdate = true;
  };
  return points;
}
