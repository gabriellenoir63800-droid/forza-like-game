import * as THREE from 'three';

// Ciel HDRI procédural : gradient + soleil + nuages + génération d'env map
export class SkySystem {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this._buildSkyDome();
    this._buildSun();
    this._buildClouds();
    this._generateEnvironment();
  }

  _buildSkyDome() {
    const geo = new THREE.SphereGeometry(4000, 48, 24);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#1a3a6a') },
        midColor: { value: new THREE.Color('#7aa5d4') },
        bottomColor: { value: new THREE.Color('#e8d8b8') },
        sunDir: { value: new THREE.Vector3(0.5, 0.35, -0.8).normalize() },
        sunColor: { value: new THREE.Color('#fff2d8') },
      },
      vertexShader: /* glsl */`
        varying vec3 vWorldDir;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(worldPos.xyz - cameraPosition);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */`
        uniform vec3 topColor, midColor, bottomColor, sunColor, sunDir;
        varying vec3 vWorldDir;
        void main() {
          float h = clamp(vWorldDir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(bottomColor, midColor, smoothstep(0.35, 0.55, h));
          col = mix(col, topColor, smoothstep(0.55, 0.95, h));
          float sun = pow(max(dot(normalize(vWorldDir), normalize(sunDir)), 0.0), 350.0);
          float glow = pow(max(dot(normalize(vWorldDir), normalize(sunDir)), 0.0), 8.0);
          col += sunColor * sun * 4.0;
          col += sunColor * glow * 0.35;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.dome = new THREE.Mesh(geo, mat);
    this.scene.add(this.dome);
  }

  _buildSun() {
    this.sunDir = new THREE.Vector3(0.5, 0.35, -0.8).normalize();
    this.sun = new THREE.DirectionalLight('#fff2d8', 3.2);
    this.sun.position.copy(this.sunDir).multiplyScalar(500);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    const d = 260;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.camera.near = 10;
    this.sun.shadow.camera.far = 1200;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.6;
    this.sun.shadow.radius = 6; // ombre douce PCF
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.ambient = new THREE.HemisphereLight('#bcd6f0', '#4a5a3a', 0.85);
    this.scene.add(this.ambient);
  }

  _buildClouds() {
    const count = 40;
    const geo = new THREE.PlaneGeometry(1, 1);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,0.9)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.35)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, depthWrite: false, opacity: 0.75,
      side: THREE.DoubleSide, fog: false,
    });
    this.clouds = new THREE.Group();
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      const angle = Math.random() * Math.PI * 2;
      const dist = 900 + Math.random() * 1400;
      m.position.set(Math.cos(angle) * dist, 320 + Math.random() * 380, Math.sin(angle) * dist);
      const s = 400 + Math.random() * 700;
      m.scale.set(s, s * 0.45, 1);
      m.lookAt(0, m.position.y, 0);
      this.clouds.add(m);
    }
    this.scene.add(this.clouds);
  }

  _generateEnvironment() {
    // Env map procédural pour les réflexions (voiture, eau)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    const geo = new THREE.SphereGeometry(100, 32, 16);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        topColor: { value: new THREE.Color('#2a4a7a') },
        bottomColor: { value: new THREE.Color('#c8b890') },
        sunDir: { value: this.sunDir.clone() },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform vec3 topColor, bottomColor, sunDir; varying vec3 vDir;
        void main(){
          float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(bottomColor, topColor, smoothstep(0.4, 0.9, h));
          float sun = pow(max(dot(normalize(vDir), normalize(sunDir)), 0.0), 200.0);
          col += vec3(1.0, 0.95, 0.85) * sun * 6.0;
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    envScene.add(new THREE.Mesh(geo, mat));
    const groundGeo = new THREE.CircleGeometry(100, 32);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshBasicMaterial({ color: '#4a5a3a' });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = -8;
    envScene.add(ground);

    this.envRT = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();
  }

  update(dt, cameraPos) {
    this.dome.position.copy(cameraPos);
    this.clouds.rotation.y += dt * 0.004;
    // Suit la voiture pour les ombres
    this.sun.target.position.set(cameraPos.x, 0, cameraPos.z);
    this.sun.position.set(
      cameraPos.x + this.sunDir.x * 500,
      this.sunDir.y * 500,
      cameraPos.z + this.sunDir.z * 500,
    );
  }
}
