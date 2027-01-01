import * as THREE from 'three';
import { ZONES } from './terrain.js';

// Ville (bâtiments), campagne (arbres, rochers), lampadaires, checkpoints
export class Scenery {
  constructor(scene, terrain) {
    this.scene = scene;
    this.terrain = terrain;
    this._buildCity();
    this._buildTrees();
    this._buildRocks();
    this._buildStreetLights();
  }

  _buildCity() {
    const city = new THREE.Group();
    const rnd = this._seededRandom(1234);
    const palette = ['#8a8f98', '#a89f8d', '#6f7680', '#98867a', '#7d8a96', '#b0a89a'];
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#2a3a4a', metalness: 0.9, roughness: 0.15, envMapIntensity: 1.6,
    });

    const blockCount = 26;
    for (let i = 0; i < blockCount; i++) {
      const angle = (i / blockCount) * Math.PI * 2 + rnd() * 0.3;
      const dist = 60 + rnd() * 110;
      const x = ZONES.city.x + Math.cos(angle) * dist;
      const z = ZONES.city.z + Math.sin(angle) * dist;
      const w = 14 + rnd() * 20;
      const d = 14 + rnd() * 20;
      const floors = 2 + Math.floor(rnd() * 9);
      const h = floors * 3.4;
      const y = this.terrain.getHeight(x, z);

      const mat = new THREE.MeshStandardMaterial({
        color: palette[Math.floor(rnd() * palette.length)],
        roughness: 0.85, metalness: 0.05,
      });
      const building = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      building.position.set(x, y + h / 2, z);
      building.rotation.y = rnd() * Math.PI;
      building.castShadow = true;
      building.receiveShadow = true;
      city.add(building);

      // Façade vitrée
      const glass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, h * 0.82, d * 0.86), glassMat);
      glass.position.set(x, y + h / 2, z);
      glass.rotation.y = building.rotation.y;
      city.add(glass);

      // Toit
      if (rnd() > 0.5) {
        const roof = new THREE.Mesh(
          new THREE.BoxGeometry(w * 0.3, 2 + rnd() * 3, d * 0.3),
          new THREE.MeshStandardMaterial({ color: '#5a5e64', roughness: 0.9 }),
        );
        roof.position.set(x, y + h + 1.5, z);
        roof.castShadow = true;
        city.add(roof);
      }
    }

    // Quelques buildings hauts au centre
    for (let i = 0; i < 5; i++) {
      const angle = rnd() * Math.PI * 2;
      const dist = rnd() * 40;
      const x = Math.cos(angle) * dist, z = Math.sin(angle) * dist;
      const h = 30 + rnd() * 45;
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(16 + rnd() * 8, h, 16 + rnd() * 8),
        new THREE.MeshStandardMaterial({ color: '#7a8894', roughness: 0.4, metalness: 0.5 }),
      );
      b.position.set(x, h / 2, z);
      b.castShadow = true;
      b.receiveShadow = true;
      city.add(b);
      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(14, h * 0.9, 14),
        glassMat,
      );
      glass.position.set(x, h / 2, z);
      city.add(glass);
    }

    this.scene.add(city);
  }

  _buildTrees() {
    const rnd = this._seededRandom(999);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#5a4632', roughness: 1 });
    const leafMats = ['#2d5a25', '#3a7a2d', '#245020', '#4a8a35'].map(
      c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 }),
    );
    const trunkGeo = new THREE.CylinderGeometry(0.35, 0.5, 3.4, 6);
    const leafGeo = new THREE.SphereGeometry(2.4, 7, 6);
    const count = 900;
    const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const leafMesh = new THREE.InstancedMesh(leafGeo, leafMats[0], count);
    leafMesh.material = leafMats[0];
    trunkMesh.castShadow = true;
    leafMesh.castShadow = true;
    leafMesh.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let placed = 0, guard = 0;
    while (placed < count && guard < count * 30) {
      guard++;
      const x = (rnd() - 0.5) * 1900;
      const z = (rnd() - 0.5) * 1900;
      const dx = x - ZONES.city.x, dz = z - ZONES.city.z;
      if (dx * dx + dz * dz < 190 * 190) continue; // pas en ville
      if (this.terrain._distToRiver(x, z) < 55) continue; // pas dans la rivière
      const roadZ = Math.sin(x * 0.004) * 120 + Math.sin(x * 0.0013) * 260;
      if (Math.abs(z - roadZ) < 16) continue; // pas sur la route
      const h = this.terrain.getHeight(x, z);
      if (h > 120) continue; // pas au-dessus des arbres
      const slope = this.terrain._getSlope(x, z);
      if (slope > 0.5) continue;

      const s = 0.7 + rnd() * 1.3;
      dummy.position.set(x, h + 1.7 * s, z);
      dummy.scale.set(s, s, s);
      dummy.rotation.y = rnd() * Math.PI * 2;
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(placed, dummy.matrix);

      dummy.position.y = h + (3.4 + 1.6) * s;
      dummy.scale.set(s * (0.8 + rnd() * 0.5), s * (0.9 + rnd() * 0.6), s * (0.8 + rnd() * 0.5));
      dummy.updateMatrix();
      leafMesh.setMatrixAt(placed, dummy.matrix);
      color.set(leafMats[Math.floor(rnd() * leafMats.length)].color);
      leafMesh.setColorAt(placed, color);
      placed++;
    }
    trunkMesh.count = placed;
    leafMesh.count = placed;
    this.scene.add(trunkMesh, leafMesh);
  }

  _buildRocks() {
    const rnd = this._seededRandom(555);
    const mat = new THREE.MeshStandardMaterial({ color: '#8a8580', roughness: 0.95, flatShading: true });
    const geo = new THREE.DodecahedronGeometry(1, 0);
    const count = 220;
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const dummy = new THREE.Object3D();
    let placed = 0, guard = 0;
    while (placed < count && guard < count * 40) {
      guard++;
      const x = (rnd() - 0.5) * 1900;
      const z = (rnd() - 0.5) * 1900;
      const dx = x - ZONES.city.x, dz = z - ZONES.city.z;
      if (dx * dx + dz * dz < 200 * 200) continue;
      const h = this.terrain.getHeight(x, z);
      const slope = this.terrain._getSlope(x, z);
      // Rochers plutôt en montagne ou près de la rivière
      const nearMountain = Math.hypot(x - ZONES.mountainCenter.x, z - ZONES.mountainCenter.z) < 800;
      const nearRiver = this.terrain._distToRiver(x, z) < 120;
      if (!nearMountain && !nearRiver && rnd() > 0.15) continue;
      const s = 0.6 + rnd() * 3.2;
      dummy.position.set(x, h + s * 0.35, z);
      dummy.scale.set(s, s * (0.5 + rnd() * 0.5), s);
      dummy.rotation.set(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI);
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    mesh.count = placed;
    this.scene.add(mesh);
  }

  _buildStreetLights() {
    const group = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: '#3a3e44', metalness: 0.7, roughness: 0.4 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: '#fff6d8', emissive: '#ffe8a0', emissiveIntensity: 1.6,
    });
    const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 8, 8);
    const lampGeo = new THREE.SphereGeometry(0.35, 10, 8);
    const armGeo = new THREE.BoxGeometry(1.6, 0.1, 0.1);

    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const r = 150;
      const x = Math.cos(angle) * r, z = Math.sin(angle) * r;
      const y = this.terrain.getHeight(x, z);
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(x, y + 4, z);
      pole.castShadow = true;
      const arm = new THREE.Mesh(armGeo, poleMat);
      arm.position.set(x - Math.cos(angle) * 0.8, y + 7.9, z - Math.sin(angle) * 0.8);
      arm.rotation.y = -angle;
      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(x - Math.cos(angle) * 1.5, y + 7.7, z - Math.sin(angle) * 1.5);
      group.add(pole, arm, lamp);
    }
    this.scene.add(group);
  }

  _seededRandom(seed) {
    let s = seed;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }
}

// Mode défi : anneaux de checkpoints dans l'ordre
export class Challenge {
  constructor(scene, terrain) {
    this.scene = scene;
    this.terrain = terrain;
    this.active = false;
    this.checkpoints = [];
    this.current = 0;
    this.time = 0;
    this.bestTime = null;
    this._buildCheckpoints();
  }

  _buildCheckpoints() {
    // Circuit : ville -> route -> montagne -> rivière -> ville
    const points = [
      { x: 0, z: -160 },
      { x: -200, z: -60 },
      { x: -420, z: -220 },
      { x: -560, z: -480 },
      { x: -420, z: -700 },
      { x: -120, z: -620 },
      { x: 260, z: -260 },
      { x: 420, z: 160 },
      { x: 240, z: 480 },
      { x: -40, z: 260 },
    ];
    const group = new THREE.Group();
    points.forEach((p, i) => {
      const y = this.terrain.getHeight(p.x, p.z);
      const geo = new THREE.TorusGeometry(9, 0.9, 12, 40);
      const mat = new THREE.MeshStandardMaterial({
        color: i === 0 ? '#00e676' : '#4fc3f7',
        emissive: i === 0 ? '#00e676' : '#1a6a9a',
        emissiveIntensity: 1.2,
        transparent: true, opacity: 0.85,
      });
      const ring = new THREE.Mesh(geo, mat);
      ring.position.set(p.x, y + 6, p.z);
      ring.lookAt(0, y + 6, 0);
      ring.visible = false;
      group.add(ring);
      this.checkpoints.push({ mesh: ring, position: new THREE.Vector3(p.x, y, p.z), index: i });
    });
    this.group = group;
    this.scene.add(group);
  }

  start() {
    this.active = true;
    this.current = 0;
    this.time = 0;
    this.checkpoints.forEach(c => { c.mesh.visible = false; });
    this.checkpoints[0].mesh.visible = true;
  }

  stop() {
    this.active = false;
    this.checkpoints.forEach(c => { c.mesh.visible = false; });
  }

  update(dt, vehiclePos) {
    if (!this.active) return null;
    this.time += dt;
    const cp = this.checkpoints[this.current];
    if (!cp) return null;
    cp.mesh.rotation.z += dt * 0.8;
    const dx = vehiclePos.x - cp.position.x;
    const dz = vehiclePos.z - cp.position.z;
    if (dx * dx + dz * dz < 12 * 12) {
      cp.mesh.visible = false;
      this.current++;
      if (this.current >= this.checkpoints.length) {
        this.active = false;
        const t = this.time;
        if (this.bestTime === null || t < this.bestTime) this.bestTime = t;
        this.checkpoints.forEach(c => { c.mesh.visible = false; });
        return { finished: true, time: t, best: this.bestTime };
      }
      this.checkpoints[this.current].mesh.visible = true;
      return { checkpoint: this.current, total: this.checkpoints.length };
    }
    return null;
  }
}
