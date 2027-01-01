import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Flou de mouvement + étalonnage colorimétrique (vignettage, saturation, contrast)
const MotionBlurShader = {
  uniforms: {
    tDiffuse: { value: null },
    uStrength: { value: 0.0 },
    uDirection: { value: new THREE.Vector2(0, 0) },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uStrength; uniform vec2 uDirection;
    varying vec2 vUv;
    void main(){
      if (uStrength < 0.001) { gl_FragColor = texture2D(tDiffuse, vUv); return; }
      vec4 sum = vec4(0.0);
      const int SAMPLES = 6;
      for (int i = 0; i < SAMPLES; i++) {
        float t = (float(i) / float(SAMPLES - 1) - 0.5) * uStrength;
        sum += texture2D(tDiffuse, vUv + uDirection * t);
      }
      gl_FragColor = sum / float(SAMPLES);
    }`,
};

const ColorGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.42 },
    uSaturation: { value: 1.12 },
    uContrast: { value: 1.06 },
    uTime: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uVignette, uSaturation, uContrast, uTime;
    varying vec2 vUv;
    void main(){
      vec4 col = texture2D(tDiffuse, vUv);
      // Contraste
      col.rgb = (col.rgb - 0.5) * uContrast + 0.5;
      // Saturation
      float luma = dot(col.rgb, vec3(0.299, 0.587, 0.114));
      col.rgb = mix(vec3(luma), col.rgb, uSaturation);
      // Vignettage
      vec2 uv = vUv - 0.5;
      float vig = smoothstep(0.85, 0.25, length(uv) * uVignette * 2.2);
      col.rgb *= vig;
      // Léger grain filmique
      float grain = fract(sin(dot(vUv + uTime, vec2(12.9898, 78.233))) * 43758.5453);
      col.rgb += (grain - 0.5) * 0.018;
      gl_FragColor = col;
    }`,
};

export class PostFX {
  constructor(renderer, scene, camera) {
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));

    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight), 0.55, 0.6, 0.85,
    );
    this.composer.addPass(this.bloom);

    this.motionBlur = new ShaderPass(MotionBlurShader);
    this.composer.addPass(this.motionBlur);

    this.colorGrade = new ShaderPass(ColorGradeShader);
    this.composer.addPass(this.colorGrade);

    this.composer.addPass(new OutputPass());
  }

  setSize(w, h) {
    this.composer.setSize(w, h);
  }

  update(dt, speedKmh, camera) {
    // Flou de mouvement proportionnel à la vitesse
    const strength = Math.max(0, (speedKmh - 40) / 260) * 0.05;
    this.motionBlur.uniforms.uStrength.value = strength;
    if (camera) {
      const dir = new THREE.Vector3();
      camera.getWorldDirection(dir);
      this.motionBlur.uniforms.uDirection.value.set(dir.x * 0.02, dir.y * 0.02);
    }
    this.colorGrade.uniforms.uTime.value += dt;
  }

  render(dt) {
    this.composer.render(dt);
  }
}
