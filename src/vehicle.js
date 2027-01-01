import * as THREE from 'three';

// Voiture Alpine construite proceduralement + physique de conduite arcade
export class Alpine {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this._buildModel();
    scene.add(this.group);

    // État physique
    this.position = new THREE.Vector3(0, 0, 120);
    this.heading = Math.PI; // face -z
    this.speed = 0; // m/s
    this.steering = 0;
    this.velocity = new THREE.Vector3();
    this.yawRate = 0;
    this.offroad = false;

    // Paramètres
    this.maxSpeed = 72; // ~260 km/h
    this.accelPower = 14;
    this.brakePower = 26;
    this.reverseMax = -12;
    this.drag = 0.42;
    this.rollResist = 1.6;
    this.grip = 8.5;

    this.headlightsOn = false;
    this._buildHeadlights();
    this._buildWheelDust();
  }

  _buildModel() {
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: '#1a3a8a', // bleu Alpine
      metalness: 0.85,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.5,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#14161a', metalness: 0.4, roughness: 0.5 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#0a0f18', metalness: 0.1, roughness: 0.05,
      transmission: 0.0, transparent: true, opacity: 0.92,
      clearcoat: 1, envMapIntensity: 2.0,
    });
    const rimMat = new THREE.MeshStandardMaterial({ color: '#c8c8d0', metalness: 0.95, roughness: 0.25 });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#101014', roughness: 0.95 });
    const lightMat = new THREE.MeshStandardMaterial({
      color: '#fff8e0', emissive: '#fff2c0', emissiveIntensity: 0.4,
    });
    const tailMat = new THREE.MeshStandardMaterial({
      color: '#8a0f0f', emissive: '#ff2020', emissiveIntensity: 0.6,
    });

    // Châssis principal (Alpine A110-like)
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.55, 4.1), bodyMat);
    body.position.y = 0.62;
    body.castShadow = true;
    this.group.add(body);

    // Nez effilé
    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.35, 1.1), bodyMat);
    nose.position.set(0, 0.5, -2.3);
    nose.castShadow = true;
    this.group.add(nose);

    // Capot arrondi
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.7, 16, 1, false, 0, Math.PI), bodyMat);
    hood.rotation.z = Math.PI / 2;
    hood.rotation.y = Math.PI / 2;
    hood.scale.set(1, 1, 0.4);
    hood.position.set(0, 0.78, -1.35);
    this.group.add(hood);

    // Cockpit / canopy vitré
    const cabin = new THREE.Mesh(new THREE.SphereGeometry(0.85, 24, 16), glassMat);
    cabin.scale.set(1.05, 0.62, 1.5);
    cabin.position.set(0, 1.02, 0.15);
    this.group.add(cabin);

    // Toit peinture
    const roof = new THREE.Mesh(new THREE.SphereGeometry(0.86, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2.6), bodyMat);
    roof.scale.set(1.05, 0.62, 1.5);
    roof.position.set(0, 1.04, 0.15);
    this.group.add(roof);

    // Aile arrière + diffuseur
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.06, 0.42), darkMat);
    spoiler.position.set(0, 1.02, 1.95);
    spoiler.castShadow = true;
    this.group.add(spoiler);
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.22, 0.5), darkMat);
    diffuser.position.set(0, 0.32, 2.0);
    this.group.add(diffuser);

    // Double bande blanche Alpine
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#f0f0f0', roughness: 0.3, metalness: 0.4 });
    for (const sx of [-0.32, 0.32]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 4.0), stripeMat);
      stripe.position.set(sx, 0.905, 0);
      this.group.add(stripe);
    }

    // Phares LED
    for (const sx of [-0.62, 0.62]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.08), lightMat);
        hl.position.set(sx, 0.62, -2.82);
        this.group.add(hl);
        const drl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.06),
          new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 1.4 }));
        drl.position.set(sx, 0.5, -2.84);
        this.group.add(drl);
    }
    // Feux arrière
    for (const sx of [-0.66, 0.66]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.09, 0.06), tailMat);
      tl.position.set(sx, 0.72, 2.06);
      this.group.add(tl);
    }

    // Roues
    this.wheels = [];
    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 24);
    wheelGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.29, 12);
    rimGeo.rotateZ(Math.PI / 2);
    const positions = [
      [-0.95, 0.36, -1.35], [0.95, 0.36, -1.35],
      [-0.95, 0.36, 1.35], [0.95, 0.36, 1.35],
    ];
    for (const [x, y, z] of positions) {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, z);
      const tire = new THREE.Mesh(wheelGeo, tireMat);
      tire.castShadow = true;
      const rim = new THREE.Mesh(rimGeo, rimMat);
      pivot.add(tire, rim);
      // Rayons
      for (let i = 0; i < 5; i++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.36), rimMat);
        spoke.rotation.x = (i / 5) * Math.PI;
        pivot.add(spoke);
      }
      this.group.add(pivot);
      this.wheels.push(pivot);
    }

    // Ombre de contact douce
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d');
    const sgrad = sctx.createRadialGradient(64, 64, 8, 64, 64, 64);
    sgrad.addColorStop(0, 'rgba(0,0,0,0.55)');
    sgrad.addColorStop(1, 'rgba(0,0,0,0)');
    sctx.fillStyle = sgrad;
    sctx.fillRect(0, 0, 128, 128);
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const blob = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 5.2),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    );
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.02;
    this.group.add(blob);
  }

  _buildHeadlights() {
    this.headlightGroup = new THREE.Group();
    for (const sx of [-0.62, 0.62]) {
      const spot = new THREE.SpotLight('#fff2d0', 0, 90, Math.PI / 7, 0.45, 1.4);
      spot.position.set(sx, 0.62, -2.8);
      spot.target.position.set(sx * 2.4, -0.6, -30);
      this.headlightGroup.add(spot, spot.target);

      // Cône volumétrique factice (lumière volumétrique pour les phares)
      const coneGeo = new THREE.ConeGeometry(4.5, 34, 24, 1, true);
      coneGeo.translate(0, -17, 0);
      coneGeo.rotateX(-Math.PI / 2);
      const coneMat = new THREE.MeshBasicMaterial({
        color: '#fff2c8', transparent: true, opacity: 0.0,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(sx, 0.55, -2.9);
      this.headlightGroup.add(cone);
      if (!this.lightCones) this.lightCones = [];
      this.lightCones.push(cone);
    }
    this.group.add(this.headlightGroup);
  }

  _buildWheelDust() {
    // Particules de poussière / fumée derrière les roues
    const count = 120;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const alphas = new Float32Array(count);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,0.8)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(canvas);

    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTex: { value: tex }, uColor: { value: new THREE.Color('#b8a888') } },
      vertexShader: `
        attribute float aSize; attribute float aAlpha; varying float vAlpha;
        void main(){ vAlpha = aAlpha; vec4 mv = modelViewMatrix * vec4(position,1.0);
          gl_PointSize = aSize * (300.0 / -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `
        uniform sampler2D uTex; uniform vec3 uColor; varying float vAlpha;
        void main(){ vec4 t = texture2D(uTex, gl_PointCoord);
          gl_FragColor = vec4(uColor, t.a * vAlpha); }`,
    });
    this.dust = new THREE.Points(geo, mat);
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);
    this.dustParticles = Array.from({ length: count }, () => ({
      life: 0, maxLife: 1, pos: new THREE.Vector3(), vel: new THREE.Vector3(), size: 1,
    }));
    this.dustCursor = 0;
  }

  toggleHeadlights() {
    this.headlightsOn = !this.headlightsOn;
    this.headlightGroup.children.forEach(c => {
      if (c.isSpotLight) c.intensity = this.headlightsOn ? 600 : 0;
    });
    if (this.lightCones) {
      this.lightCones.forEach(c => { c.material.opacity = this.headlightsOn ? 0.14 : 0; });
    }
  }

  reset(x, z, terrain) {
    this.position.set(x, terrain.getHeight(x, z), z);
    this.speed = 0;
    this.heading = Math.PI;
  }

  update(dt, input, terrain) {
    // --- Entrée ---
    const throttle = input.forward ? 1 : 0;
    const brake = input.backward ? 1 : 0;
    const steerInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const handbrake = input.handbrake;

    // --- Direction ---
    const speedFactor = Math.min(1, Math.abs(this.speed) / 8);
    const targetSteer = steerInput * 0.55 * (1 - Math.min(0.55, Math.abs(this.speed) / 90));
    this.steering += (targetSteer - this.steering) * Math.min(1, dt * 7);

    // --- Accélération / frein ---
    const onRoad = this._onRoad(terrain);
    this.offroad = !onRoad;
    const gripFactor = onRoad ? 1 : 0.62;

    if (throttle) {
      const power = this.accelPower * gripFactor * (1 - Math.max(0, this.speed) / this.maxSpeed);
      this.speed += power * dt;
    }
    if (brake) {
      if (this.speed > 0.5) this.speed -= this.brakePower * dt;
      else this.speed = Math.max(this.reverseMax, this.speed - this.accelPower * 0.5 * dt);
    }
    if (!throttle && !brake) {
      const decel = this.rollResist * dt + this.drag * this.speed * dt * 0.02;
      if (Math.abs(this.speed) <= decel) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * decel;
    }
    if (handbrake) {
      this.speed *= Math.max(0, 1 - dt * 1.8);
    }
    this.speed = THREE.MathUtils.clamp(this.speed, this.reverseMax, this.maxSpeed);

    // --- Rotation (modèle bicyclette simplifié) ---
    if (Math.abs(this.speed) > 0.2) {
      const wheelBase = 2.7;
      const targetYaw = (this.speed / wheelBase) * Math.tan(this.steering) * gripFactor;
      this.yawRate += (targetYaw - this.yawRate) * Math.min(1, dt * 6);
    } else {
      this.yawRate *= Math.max(0, 1 - dt * 8);
    }
    if (handbrake && Math.abs(this.speed) > 6) {
      this.yawRate *= 1.6; // drift
    }
    this.heading += this.yawRate * dt;

    // --- Déplacement ---
    const forward = new THREE.Vector3(-Math.sin(this.heading), 0, -Math.cos(this.heading));
    this.position.addScaledVector(forward, this.speed * dt);

    // Limites du monde
    const half = 980;
    this.position.x = THREE.MathUtils.clamp(this.position.x, -half, half);
    this.position.z = THREE.MathUtils.clamp(this.position.z, -half, half);

    // Suivre le terrain
    const groundH = terrain.getHeight(this.position.x, this.position.z);
    this.position.y += (groundH - this.position.y) * Math.min(1, dt * 10);

    // --- Appliquer au groupe 3D ---
    this.group.position.copy(this.position);
    this.group.rotation.y = this.heading;
    // Inclinaison dans les virages + tangage
    const roll = -this.yawRate * this.speed * 0.006;
    const pitch = -throttle * 0.02 + brake * 0.03;
    this.group.rotation.z += (roll - this.group.rotation.z) * Math.min(1, dt * 5);
    this.group.rotation.x += (pitch - this.group.rotation.x) * Math.min(1, dt * 5);

    // Roues
    const spin = (this.speed / 0.36) * dt;
    this.wheels.forEach((w, i) => {
      w.rotation.x -= spin;
      if (i < 2) w.rotation.y = this.steering;
    });

    // --- Poussière / fumée ---
    this._updateDust(dt, forward, onRoad, handbrake);
  }

  _onRoad(terrain) {
    const x = this.position.x, z = this.position.z;
    const roadZ = Math.sin(x * 0.004) * 120 + Math.sin(x * 0.0013) * 260;
    if (Math.abs(z - roadZ) < 9) return true;
    const dx = x - 0, dz = z - 0;
    if (dx * dx + dz * dz < 170 * 170) return true; // ville
    return false;
  }

  _updateDust(dt, forward, onRoad, handbrake) {
    const intensity = this.offroad && Math.abs(this.speed) > 4
      ? Math.min(1, Math.abs(this.speed) / 25)
      : (handbrake && Math.abs(this.speed) > 8 ? 0.8 : 0);

    if (intensity > 0.05 && Math.random() < intensity * 0.9) {
      const p = this.dustParticles[this.dustCursor];
      this.dustCursor = (this.dustCursor + 1) % this.dustParticles.length;
      const side = Math.random() > 0.5 ? 1 : -1;
      const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0));
      p.pos.copy(this.position)
        .addScaledVector(forward, -1.4)
        .addScaledVector(right, side * 0.95);
      p.pos.y += 0.25;
      p.vel.set(
        (Math.random() - 0.5) * 2 - forward.x * this.speed * 0.12,
        1 + Math.random() * 1.6,
        (Math.random() - 0.5) * 2 - forward.z * this.speed * 0.12,
      );
      p.life = p.maxLife = 1.2 + Math.random();
      p.size = 30 + Math.random() * 40;
    }

    const posAttr = this.dust.geometry.attributes.position;
    const sizeAttr = this.dust.geometry.attributes.aSize;
    const alphaAttr = this.dust.geometry.attributes.aAlpha;
    for (let i = 0; i < this.dustParticles.length; i++) {
      const p = this.dustParticles[i];
      if (p.life > 0) {
        p.life -= dt;
        p.pos.addScaledVector(p.vel, dt);
        p.vel.y -= dt * 0.6;
        p.vel.multiplyScalar(1 - dt * 1.4);
        posAttr.setXYZ(i, p.pos.x, p.pos.y, p.pos.z);
        sizeAttr.setX(i, p.size * (1 + (1 - p.life / p.maxLife) * 1.6));
        alphaAttr.setX(i, Math.max(0, p.life / p.maxLife) * 0.5);
      } else {
        alphaAttr.setX(i, 0);
      }
    }
    posAttr.needsUpdate = true;
    sizeAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;
  }

  getSpeedKmH() {
    return Math.abs(this.speed) * 3.6;
  }

  getGear() {
    if (this.speed < -0.5) return 'R';
    if (Math.abs(this.speed) < 0.5) return 'N';
    const gears = [0, 45, 80, 120, 165, 210, 260]; // km/h
    const kmh = this.getSpeedKmH();
    for (let i = 1; i < gears.length; i++) {
      if (kmh < gears[i]) return String(i);
    }
    return '6';
  }
}
