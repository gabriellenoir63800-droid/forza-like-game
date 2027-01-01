import * as THREE from 'three';
import { PerlinNoise } from './noise.js';

export const WORLD_SIZE = 2000;
export const TERRAIN_SEGMENTS = 256;

// Zone de la ville (plate), campagne, montagne et rivière
export const ZONES = {
  city: { x: 0, z: 0, radius: 180 },
  mountainCenter: { x: -550, z: -550 },
  riverPath: [
    { x: 800, z: -900 }, { x: 500, z: -400 }, { x: 300, z: 100 },
    { x: 450, z: 600 }, { x: 800, z: 900 },
  ],
};

export class Terrain {
  constructor(scene) {
    this.scene = scene;
    this.noise = new PerlinNoise(42);
    this.noise2 = new PerlinNoise(7331);
    this.heightData = null;
    this._generateHeightmap();
    this._buildMesh();
  }

  // Hauteur du terrain à une position (x,z) monde
  getHeight(x, z) {
    const half = WORLD_SIZE / 2;
    const gx = (x + half) / WORLD_SIZE;
    const gz = (z + half) / WORLD_SIZE;
    const seg = TERRAIN_SEGMENTS;
    const fx = gx * seg, fz = gz * seg;
    const x0 = Math.floor(fx), z0 = Math.floor(fz);
    const x1 = Math.min(x0 + 1, seg), z1 = Math.min(z0 + 1, seg);
    const tx = fx - x0, tz = fz - z0;
    const h = this.heightData;
    const h00 = h[z0 * (seg + 1) + x0];
    const h10 = h[z0 * (seg + 1) + x1];
    const h01 = h[z1 * (seg + 1) + x0];
    const h11 = h[z1 * (seg + 1) + x1];
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  }

  _generateHeightmap() {
    const seg = TERRAIN_SEGMENTS;
    const half = WORLD_SIZE / 2;
    const heights = new Float32Array((seg + 1) * (seg + 1));

    for (let j = 0; j <= seg; j++) {
      for (let i = 0; i <= seg; i++) {
        const x = (i / seg) * WORLD_SIZE - half;
        const z = (j / seg) * WORLD_SIZE - half;
        let h = this._rawHeight(x, z);
        heights[j * (seg + 1) + i] = h;
      }
    }

    // Aplatir la zone ville et la route principale
    this._flattenZone(heights, ZONES.city.x, ZONES.city.z, ZONES.city.radius, 4);
    this._carveRiver(heights);
    this._carveMainRoad(heights);

    this.heightData = heights;
  }

  _rawHeight(x, z) {
    const n = this.noise, n2 = this.noise2;
    // Montagne au nord-ouest
    const dx = x - ZONES.mountainCenter.x;
    const dz = z - ZONES.mountainCenter.z;
    const mountainDist = Math.sqrt(dx * dx + dz * dz);
    const mountainMask = Math.max(0, 1 - mountainDist / 700);
    const ridged = n.ridged(x * 0.0012, z * 0.0012, 0.5, 5);
    let h = ridged * 220 * mountainMask * mountainMask;

    // Collines campagne
    h += n.fbm(x * 0.002, z * 0.002, 1.7, 4) * 35;
    h += n2.fbm(x * 0.008, z * 0.008, 3.1, 3) * 6;

    // Plaine douce vers le sud-est
    const plainMask = Math.max(0, (x + z) / 2000 + 0.5);
    h *= (1 - plainMask * 0.55);

    return h;
  }

  _flattenZone(heights, cx, cz, radius, targetH) {
    const seg = TERRAIN_SEGMENTS;
    const half = WORLD_SIZE / 2;
    const r2 = radius * radius;
    const falloff = radius * 0.6;
    for (let j = 0; j <= seg; j++) {
      for (let i = 0; i <= seg; i++) {
        const x = (i / seg) * WORLD_SIZE - half;
        const z = (j / seg) * WORLD_SIZE - half;
        const d2 = (x - cx) * (x - cx) + (z - cz) * (z - cz);
        if (d2 < r2) {
          const d = Math.sqrt(d2);
          const t = d < radius - falloff ? 1 : 1 - (d - (radius - falloff)) / falloff;
          const idx = j * (seg + 1) + i;
          heights[idx] = heights[idx] * (1 - t) + targetH * t;
        }
      }
    }
  }

  _distToRiver(x, z) {
    const pts = ZONES.riverPath;
    let min = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      min = Math.min(min, this._distToSegment(x, z, pts[i], pts[i + 1]));
    }
    return min;
  }

  _distToSegment(px, pz, a, b) {
    const abx = b.x - a.x, abz = b.z - a.z;
    const apx = px - a.x, apz = pz - a.z;
    const t = Math.max(0, Math.min(1, (apx * abx + apz * abz) / (abx * abx + abz * abz)));
    const dx = px - (a.x + abx * t), dz = pz - (a.z + abz * t);
    return Math.sqrt(dx * dx + dz * dz);
  }

  _carveRiver(heights) {
    const seg = TERRAIN_SEGMENTS;
    const half = WORLD_SIZE / 2;
    const riverWidth = 45, bankWidth = 90;
    for (let j = 0; j <= seg; j++) {
      for (let i = 0; i <= seg; i++) {
        const x = (i / seg) * WORLD_SIZE - half;
        const z = (j / seg) * WORLD_SIZE - half;
        const d = this._distToRiver(x, z);
        if (d < bankWidth) {
          const idx = j * (seg + 1) + i;
          const target = -6;
          if (d < riverWidth) {
            heights[idx] = target;
          } else {
            const t = (d - riverWidth) / (bankWidth - riverWidth);
            heights[idx] = target + (heights[idx] - target) * t * t;
          }
        }
      }
    }
  }

  _carveMainRoad(heights) {
    // Route qui traverse la carte d'est en ouest en passant par la ville
    const seg = TERRAIN_SEGMENTS;
    const half = WORLD_SIZE / 2;
    const roadWidth = 14, shoulder = 26;
    for (let j = 0; j <= seg; j++) {
      for (let i = 0; i <= seg; i++) {
        const x = (i / seg) * WORLD_SIZE - half;
        const z = (j / seg) * WORLD_SIZE - half;
        // Route sinueuse le long de z = f(x)
        const roadZ = Math.sin(x * 0.004) * 120 + Math.sin(x * 0.0013) * 260;
        const d = Math.abs(z - roadZ);
        if (d < shoulder) {
          const idx = j * (seg + 1) + i;
          const t = d < roadWidth ? 1 : 1 - (d - roadWidth) / (shoulder - roadWidth);
          // On aplatit vers la hauteur de la route (moyenne locale adoucie)
          heights[idx] = heights[idx] * (1 - t * 0.85);
        }
      }
    }
  }

  _buildMesh() {
    const seg = TERRAIN_SEGMENTS;
    const half = WORLD_SIZE / 2;
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, seg, seg);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cGrass = new THREE.Color('#4a7c3a');
    const cGrassDark = new THREE.Color('#2d5a25');
    const cRock = new THREE.Color('#8a8580');
    const cSnow = new THREE.Color('#f0f4f8');
    const cSand = new THREE.Color('#c2b280');
    const cRoad = new THREE.Color('#3a3a3a');
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = this.getHeight(x, z);
      pos.setY(i, h);

      const slope = this._getSlope(x, z);
      const riverD = this._distToRiver(x, z);
      const roadZ = Math.sin(x * 0.004) * 120 + Math.sin(x * 0.0013) * 260;
      const roadD = Math.abs(z - roadZ);

      if (h < -2 && riverD < 60) tmp.copy(cSand).lerp(new THREE.Color('#5a8a9a'), 0.4);
      else if (roadD < 13) tmp.copy(cRoad);
      else if (h > 150) tmp.copy(cRock).lerp(cSnow, Math.min(1, (h - 150) / 90));
      else if (slope > 0.55) tmp.copy(cRock);
      else {
        const n = this.noise2.noise3(x * 0.02, 0, z * 0.02) * 0.5 + 0.5;
        tmp.copy(cGrassDark).lerp(cGrass, n);
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      metalness: 0.0,
    });

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = false;
    this.scene.add(this.mesh);

    this._buildWater();
    this._buildRoad();
  }

  _getSlope(x, z) {
    const e = 4;
    const hL = this.getHeight(x - e, z), hR = this.getHeight(x + e, z);
    const hD = this.getHeight(x, z - e), hU = this.getHeight(x, z + e);
    const dx = (hR - hL) / (2 * e), dz = (hU - hD) / (2 * e);
    return Math.min(1, Math.sqrt(dx * dx + dz * dz));
  }

  _buildWater() {
    // Rivière : plan d'eau au niveau -4 suivant la trace de la rivière
    const pts = ZONES.riverPath;
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p.x, -4, p.z)));
    const segments = 120;
    const positions = [];
    const uvs = [];
    const indices = [];
    const width = 42;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const p = curve.getPoint(t);
      const tangent = curve.getTangent(t);
      const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
      const left = p.clone().addScaledVector(normal, width / 2);
      const right = p.clone().addScaledVector(normal, -width / 2);
      positions.push(left.x, left.y, left.z, right.x, right.y, right.z);
      uvs.push(0, t * 20, 1, t * 20);
      if (i < segments) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: '#2a6a8a',
      roughness: 0.08,
      metalness: 0.65,
      transparent: true,
      opacity: 0.92,
      envMapIntensity: 1.4,
    });
    this.water = new THREE.Mesh(geo, mat);
    this.water.receiveShadow = false;
    this.scene.add(this.water);
    this.waterTime = 0;
  }

  _buildRoad() {
    // Ruban de route le long de la route sinueuse
    const segments = 400;
    const positions = [];
    const indices = [];
    const uvs = [];
    const halfWidth = 7;
    const half = WORLD_SIZE / 2;
    for (let i = 0; i <= segments; i++) {
      const x = -half + (i / segments) * WORLD_SIZE;
      const z = Math.sin(x * 0.004) * 120 + Math.sin(x * 0.0013) * 260;
      const dzdx = Math.cos(x * 0.004) * 120 * 0.004 + Math.cos(x * 0.0013) * 260 * 0.0013;
      const len = Math.sqrt(1 + dzdx * dzdx);
      const nx = -dzdx / len, nz = 1 / len;
      const yL = this.getHeight(x + nx * halfWidth, z + nz * halfWidth);
      const yR = this.getHeight(x - nx * halfWidth, z - nz * halfWidth);
      positions.push(
        x + nx * halfWidth, yL + 0.15, z + nz * halfWidth,
        x - nx * halfWidth, yR + 0.15, z - nz * halfWidth,
      );
      uvs.push(0, i * 0.5, 1, i * 0.5);
      if (i < segments) {
        const a = i * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    // Texture de route procédurale (ligne centrale)
    const canvas = document.createElement('canvas');
    canvas.width = 64; canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#3a3a3a'; ctx.fillRect(0, 0, 64, 256);
    ctx.fillStyle = '#d8d8d8';
    for (let y = 0; y < 256; y += 64) ctx.fillRect(30, y, 4, 32);
    ctx.fillStyle = '#e8e8e8';
    ctx.fillRect(2, 0, 3, 256); ctx.fillRect(59, 0, 3, 256);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;

    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 });
    this.road = new THREE.Mesh(geo, mat);
    this.road.receiveShadow = true;
    this.scene.add(this.road);
  }

  update(dt) {
    if (this.water) {
      this.waterTime += dt;
      this.water.material.roughness = 0.08 + Math.sin(this.waterTime * 2) * 0.02;
    }
  }
}
