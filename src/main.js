import * as THREE from 'three';
import { Terrain } from './terrain.js';
import { SkySystem } from './sky.js';
import { Alpine } from './vehicle.js';
import { Scenery, Challenge } from './scenery.js';
import { PostFX } from './effects.js';

class Game {
  constructor() {
    this.container = document.getElementById('app');
    this._initRenderer();
    this._initScene();
    this._initInput();
    this._initUI();
    this.clock = new THREE.Clock();
    this.cameraMode = 0; // 0: chase, 1: hood, 2: cinematic
    this._animate();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap; // ombre douce
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; // étalonnage HDR
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.container.appendChild(this.renderer.domElement);
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#a8bcd0', 0.00042);

    this.camera = new THREE.PerspectiveCamera(
      62, window.innerWidth / window.innerHeight, 0.3, 6000,
    );
    this.camera.position.set(0, 8, 140);

    this.terrain = new Terrain(this.scene);
    this.sky = new SkySystem(this.scene, this.renderer);
    this.vehicle = new Alpine(this.scene);
    this.vehicle.position.set(0, this.terrain.getHeight(0, 120), 120);
    this.scenery = new Scenery(this.scene, this.terrain);
    this.challenge = new Challenge(this.scene, this.terrain);
    this.postFX = new PostFX(this.renderer, this.scene, this.camera);

    this.started = false;
    window.addEventListener('resize', () => this._onResize());
  }

  _initInput() {
    this.input = { forward: false, backward: false, left: false, right: false, handbrake: false };
    const keyMap = {
      KeyZ: 'forward', KeyW: 'forward', ArrowUp: 'forward',
      KeyS: 'backward', ArrowDown: 'backward',
      KeyA: 'left', ArrowLeft: 'left',
      KeyD: 'right', ArrowRight: 'right',
      Space: 'handbrake',
    };
    window.addEventListener('keydown', (e) => {
      if (keyMap[e.code]) { this.input[keyMap[e.code]] = true; e.preventDefault(); }
      if (e.code === 'KeyC') this.cameraMode = (this.cameraMode + 1) % 3;
      if (e.code === 'KeyL') this.vehicle.toggleHeadlights();
      if (e.code === 'Digit1') this._setMode('free');
      if (e.code === 'Digit2') this._setMode('challenge');
    });
    window.addEventListener('keyup', (e) => {
      if (keyMap[e.code]) { this.input[keyMap[e.code]] = false; e.preventDefault(); }
    });
  }

  _initUI() {
    const menu = document.getElementById('menu');
    const loading = document.getElementById('loading');
    loading.style.display = 'none';
    menu.classList.remove('hidden');

    document.getElementById('play-btn').addEventListener('click', () => {
      menu.classList.add('hidden');
      this.started = true;
    });

    const btnFree = document.getElementById('btn-free');
    const btnChallenge = document.getElementById('btn-challenge');
    btnFree.addEventListener('click', () => this._setMode('free'));
    btnChallenge.addEventListener('click', () => this._setMode('challenge'));

    this.hudSpeed = document.getElementById('speed');
    this.hudGear = document.getElementById('gear');
    this.challengeInfo = document.getElementById('challenge-info');
    this.challengeTimer = document.getElementById('challenge-timer');
    this.challengeCheckpoints = document.getElementById('challenge-checkpoints');
  }

  _setMode(mode) {
    const btnFree = document.getElementById('btn-free');
    const btnChallenge = document.getElementById('btn-challenge');
    if (mode === 'free') {
      this.challenge.stop();
      this.challengeInfo.style.display = 'none';
      btnFree.classList.add('active');
      btnChallenge.classList.remove('active');
      this.mode = 'free';
    } else {
      this.challenge.start();
      this.vehicle.reset(0, -160, this.terrain);
      this.challengeInfo.style.display = 'block';
      btnChallenge.classList.add('active');
      btnFree.classList.remove('active');
      this.mode = 'challenge';
    }
  }

  _onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.postFX.setSize(window.innerWidth, window.innerHeight);
  }

  _updateCamera(dt) {
    const v = this.vehicle;
    const forward = new THREE.Vector3(-Math.sin(v.heading), 0, -Math.cos(v.heading));
    if (this.cameraMode === 0) {
      // Caméra poursuite
      const desired = v.position.clone()
        .addScaledVector(forward, -8.5)
        .add(new THREE.Vector3(0, 3.6, 0));
      this.camera.position.lerp(desired, Math.min(1, dt * 4.5));
      const lookAt = v.position.clone().addScaledVector(forward, 6).add(new THREE.Vector3(0, 1.2, 0));
      this.camera.lookAt(lookAt);
      this.camera.fov += ((62 + Math.min(14, v.getSpeedKmH() * 0.045)) - this.camera.fov) * Math.min(1, dt * 3);
    } else if (this.cameraMode === 1) {
      // Caméra capot
      const hoodPos = v.position.clone().addScaledVector(forward, -0.4).add(new THREE.Vector3(0, 1.35, 0));
      this.camera.position.copy(hoodPos);
      this.camera.lookAt(v.position.clone().addScaledVector(forward, 20).add(new THREE.Vector3(0, 1.1, 0)));
      this.camera.fov += (68 - this.camera.fov) * Math.min(1, dt * 3);
    } else {
      // Caméra cinématique latérale
      const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0));
      const desired = v.position.clone()
        .addScaledVector(right, 7)
        .addScaledVector(forward, -3)
        .add(new THREE.Vector3(0, 2.2, 0));
      this.camera.position.lerp(desired, Math.min(1, dt * 3));
      this.camera.lookAt(v.position.clone().add(new THREE.Vector3(0, 0.8, 0)));
      this.camera.fov += (55 - this.camera.fov) * Math.min(1, dt * 3);
    }
    this.camera.updateProjectionMatrix();
  }

  _updateHUD() {
    const kmh = Math.round(this.vehicle.getSpeedKmH());
    this.hudSpeed.textContent = kmh;
    this.hudGear.textContent = this.vehicle.getGear();
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    const dt = Math.min(this.clock.getDelta(), 0.05);

    if (this.started) {
      this.vehicle.update(dt, this.input, this.terrain);
      this._updateCamera(dt);
      this._updateHUD();
      if (this.mode === 'challenge') {
        const result = this.challenge.update(dt, this.vehicle.position);
        const t = this.challenge.time;
        const mins = Math.floor(t / 60);
        const secs = Math.floor(t % 60);
        const ms = Math.floor((t % 1) * 1000);
        this.challengeTimer.textContent =
          `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
        this.challengeCheckpoints.textContent =
          `Checkpoints : ${this.challenge.current}/${this.challenge.checkpoints.length}` +
          (this.challenge.bestTime !== null ? `  —  Record : ${this.challenge.bestTime.toFixed(2)}s` : '');
        if (result?.finished) {
          alert(`Défi terminé ! Temps : ${result.time.toFixed(2)} s` +
            (result.best === result.time ? ' — Nouveau record !' : ` (Record : ${result.best.toFixed(2)} s)`));
          this._setMode('free');
        }
      }
    } else {
      // Caméra lente en orbite sur le menu
      const t = performance.now() * 0.00008;
      this.camera.position.set(Math.cos(t) * 220, 60, Math.sin(t) * 220);
      this.camera.lookAt(0, 10, 0);
    }

    this.terrain.update(dt);
    this.sky.update(dt, this.camera.position);
    this.postFX.update(dt, this.vehicle.getSpeedKmH(), this.camera);
    this.postFX.render(dt);
  }
}

new Game();
