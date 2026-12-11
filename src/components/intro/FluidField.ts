import * as THREE from "three";
import { advectionFragment, divergenceFragment, fluidVertex, gradientFragment, pressureFragment, revealFragment, splatFragment } from "./fluidShaders";

export type FluidSplat = { x: number; y: number; dx: number; dy: number; weight: number };
type TargetPair = { read: THREE.WebGLRenderTarget; write: THREE.WebGLRenderTarget };

function swap(pair: TargetPair) {
  [pair.read, pair.write] = [pair.write, pair.read];
}

/** The CodePen's velocity, pressure and dye passes, composited over the cover. */
export class FluidField {
  private readonly targets: THREE.WebGLRenderTarget[] = [];
  private readonly materials: THREE.ShaderMaterial[] = [];
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly velocity: TargetPair;
  private readonly pressure: TargetPair;
  private readonly dye: TargetPair;
  private readonly divergence: THREE.WebGLRenderTarget;
  private readonly splat: THREE.ShaderMaterial;
  private readonly advect: THREE.ShaderMaterial;
  private readonly divergencePass: THREE.ShaderMaterial;
  private readonly pressurePass: THREE.ShaderMaterial;
  private readonly gradientPass: THREE.ShaderMaterial;
  private readonly reveal: THREE.ShaderMaterial;
  private readonly velocityTexel: THREE.Vector2;
  private readonly dyeTexel: THREE.Vector2;
  private readonly videoTexture: THREE.VideoTexture;
  private shaderFailed = false;

  constructor(canvas: HTMLCanvasElement, private readonly video: HTMLVideoElement, width: number, height: number) {
    const context = canvas.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: false, depth: false });
    if (!context?.getExtension("EXT_color_buffer_float")) throw new Error("Floating-point render targets unavailable");

    this.renderer = new THREE.WebGLRenderer({ canvas, context, premultipliedAlpha: false });
    this.renderer.debug.onShaderError = () => { this.shaderFailed = true; };
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    this.renderer.setSize(width, height, false);
    this.renderer.setClearColor(0, 0);

    const aspect = width / height;
    const dimensions = (short: number): [number, number] => {
      const long = Math.min(1280, Math.round(short * Math.max(aspect, 1 / aspect)));
      return aspect >= 1 ? [long, short] : [short, long];
    };
    const [w, h] = dimensions(128);
    const [dw, dh] = dimensions(512);
    this.velocityTexel = new THREE.Vector2(1 / w, 1 / h);
    this.dyeTexel = new THREE.Vector2(1 / dw, 1 / dh);
    this.velocity = this.pair(w, h);
    this.pressure = this.pair(w, h);
    this.dye = this.pair(dw, dh, THREE.LinearFilter);
    this.divergence = this.target(w, h);

    this.splat = this.material(splatFragment, {
      uInput: null, uPoint: new THREE.Vector2(), uValue: new THREE.Vector3(), uAspect: aspect, uRadius: 1.3 / height,
    });
    this.advect = this.material(advectionFragment, {
      uVelocity: null, uInput: null, uInputTexel: this.velocityTexel, uDt: 0, uDissipation: 1,
    });
    this.divergencePass = this.material(divergenceFragment, { uVelocity: null });
    this.pressurePass = this.material(pressureFragment, { uPressure: null, uDivergence: null });
    this.gradientPass = this.material(gradientFragment, { uPressure: null, uVelocity: null });

    this.videoTexture = new THREE.VideoTexture(video);
    this.videoTexture.needsUpdate = true;
    const videoAspect = video.videoWidth / video.videoHeight;
    this.reveal = this.material(revealFragment, {
      uDye: null, uVideo: this.videoTexture, uFade: 1,
      uVideoScale: new THREE.Vector2(Math.min(1, aspect / videoAspect), Math.min(1, videoAspect / aspect)),
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.splat);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.reset();
  }

  private target(width: number, height: number, filter: THREE.MagnificationTextureFilter = THREE.NearestFilter) {
    const target = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType, minFilter: filter, magFilter: filter,
      depthBuffer: false, stencilBuffer: false,
    });
    this.targets.push(target);
    return target;
  }

  private pair(width: number, height: number, filter?: THREE.MagnificationTextureFilter): TargetPair {
    return { read: this.target(width, height, filter), write: this.target(width, height, filter) };
  }

  private material(fragmentShader: string, values: Record<string, unknown>) {
    const uniforms: Record<string, THREE.IUniform> = { uTexel: { value: this.velocityTexel } };
    for (const [key, value] of Object.entries(values)) uniforms[key] = { value };
    const material = new THREE.ShaderMaterial({
      vertexShader: fluidVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false,
      toneMapped: false, blending: THREE.NoBlending,
    });
    this.materials.push(material);
    return material;
  }

  private pass(material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.camera);
    if (this.shaderFailed) throw new Error("Cover fluid shader failed to compile");
  }

  reset() {
    for (const target of this.targets) {
      this.renderer.setRenderTarget(target);
      this.renderer.clear();
    }
    this.renderer.setRenderTarget(null);
    this.renderer.clear();
  }

  step(dt: number, point: FluidSplat | undefined, fade: number) {
    const splat = this.splat.uniforms;
    if (point) {
      splat.uPoint.value.set(point.x, point.y);
      splat.uValue.value.set(point.dx, point.dy, 0);
      splat.uInput.value = this.velocity.read.texture;
      this.pass(this.splat, this.velocity.write);
      swap(this.velocity);

      const { weight } = point;
      splat.uValue.value.set(.2 * weight, .5 * weight, .8 * weight);
      splat.uInput.value = this.dye.read.texture;
      this.pass(this.splat, this.dye.write);
      swap(this.dye);
    }

    this.divergencePass.uniforms.uVelocity.value = this.velocity.read.texture;
    this.pass(this.divergencePass, this.divergence);
    this.pressurePass.uniforms.uDivergence.value = this.divergence.texture;
    for (let i = 0; i < 10; i++) {
      this.pressurePass.uniforms.uPressure.value = this.pressure.read.texture;
      this.pass(this.pressurePass, this.pressure.write);
      swap(this.pressure);
    }
    this.gradientPass.uniforms.uPressure.value = this.pressure.read.texture;
    this.gradientPass.uniforms.uVelocity.value = this.velocity.read.texture;
    this.pass(this.gradientPass, this.velocity.write);
    swap(this.velocity);

    const advect = this.advect.uniforms;
    advect.uVelocity.value = this.velocity.read.texture;
    advect.uInput.value = this.velocity.read.texture;
    advect.uInputTexel.value = this.velocityTexel;
    advect.uDt.value = dt;
    advect.uDissipation.value = .9 ** (60 * dt);
    this.pass(this.advect, this.velocity.write);
    swap(this.velocity);

    advect.uVelocity.value = this.velocity.read.texture;
    advect.uInput.value = this.dye.read.texture;
    advect.uInputTexel.value = this.dyeTexel;
    advect.uDissipation.value = .995 ** (60 * dt);
    this.pass(this.advect, this.dye.write);
    swap(this.dye);

    // Intro video is paused and scrubbed. Some browsers don't dispatch a video
    // frame callback for a paused seek until playback starts again.
    if (this.video.readyState >= 2 && this.video.currentTime !== this.lastVideoTime) {
      this.videoTexture.needsUpdate = true;
      this.lastVideoTime = this.video.currentTime;
    }
    this.reveal.uniforms.uDye.value = this.dye.read.texture;
    this.reveal.uniforms.uFade.value = fade;
    this.pass(this.reveal, null);
  }

  private lastVideoTime = -1;

  dispose() {
    for (const target of this.targets) target.dispose();
    for (const material of this.materials) material.dispose();
    this.videoTexture.dispose();
    this.quad.geometry.dispose();
    this.renderer.dispose();
  }
}
