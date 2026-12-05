import * as THREE from "three";
import { hoverLook } from "./hoverLook";
import { fluidTuning } from "./fluidTuning";
import { advectionFragment, curlFragment, deformationFragment, divergenceFragment, fluidVertex, gradientFragment, pressureFragment, splatFragment, viscosityFragment, vorticityFragment } from "./fluidShaders";

/** `w` scales the dye (sub-stepped strokes split one event's dye). */
export type FluidSplat = { x: number; y: number; dx: number; dy: number; w?: number };
type Pair = { read: THREE.WebGLRenderTarget; write: THREE.WebGLRenderTarget };
const swap = (pair: Pair) => { const old = pair.read; pair.read = pair.write; pair.write = old; };

/** Bounded GPU fluid solver; owned by the intro's existing renderer. */
export class FluidField {
  private targets: THREE.WebGLRenderTarget[] = [];
  private materials: THREE.ShaderMaterial[] = [];
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private velocity: Pair;
  private dye: Pair;
  private pressure: Pair;
  private deformation: Pair;
  private divergence: THREE.WebGLRenderTarget;
  private viscousSource: THREE.WebGLRenderTarget;
  private viscosity: THREE.ShaderMaterial;
  private curl: THREE.WebGLRenderTarget;
  private splat: THREE.ShaderMaterial;
  private advect: THREE.ShaderMaterial;
  private divergencePass: THREE.ShaderMaterial;
  private pressurePass: THREE.ShaderMaterial;
  private gradientPass: THREE.ShaderMaterial;
  private curlPass: THREE.ShaderMaterial;
  private vorticity: THREE.ShaderMaterial;
  private deform: THREE.ShaderMaterial;
  private texel: THREE.Vector2;
  private dyeTexel: THREE.Vector2;
  private aspect: number;
  private viewport = new THREE.Vector4();
  private clearColor = new THREE.Color();

  constructor(private renderer: THREE.WebGLRenderer, private width: number, private height: number) {
    if (!renderer.getContext().getExtension("EXT_color_buffer_float")) throw new Error("Half-float render targets unavailable");
    this.aspect = width / height;
    const dimensions = (short: number) => {
      const long = Math.min(1024, Math.round(short * Math.max(this.aspect, 1 / this.aspect)));
      return width >= height ? [long, short] : [short, long];
    };
    // Velocity stays coarse; dye was 512 — 256 keeps trails soft enough and
    // cuts the expensive advect/deform targets roughly 4× in pixels.
    const [w, h] = dimensions(96);
    const [dw, dh] = dimensions(256);
    this.texel = new THREE.Vector2(1 / w, 1 / h);
    this.dyeTexel = new THREE.Vector2(1 / dw, 1 / dh);
    this.velocity = this.pair(w, h);
    this.pressure = this.pair(w, h);
    this.dye = this.pair(dw, dh, THREE.LinearFilter);
    this.deformation = this.pair(dw, dh, THREE.LinearFilter);
    this.divergence = this.target(w, h);
    this.viscousSource = this.target(w, h);
    this.curl = this.target(w, h);
    this.splat = this.material(splatFragment, { uInput: null, uPoint: new THREE.Vector2(), uValue: new THREE.Vector3(), uAspect: this.aspect, uRadius: 1.8 / height });
    this.advect = this.material(advectionFragment, { uVelocity: null, uInput: null, uInputTexel: this.texel, uDt: 0, uDissipation: 1 });
    this.divergencePass = this.material(divergenceFragment, { uVelocity: null });
    this.pressurePass = this.material(pressureFragment, { uPressure: null, uDivergence: null });
    this.gradientPass = this.material(gradientFragment, { uPressure: null, uVelocity: null });
    this.viscosity = this.material(viscosityFragment, { uVelocity: null, uOriginal: null, uViscosity: 0 });
    this.curlPass = this.material(curlFragment, { uVelocity: null });
    this.vorticity = this.material(vorticityFragment, { uVelocity: null, uCurl: null, uDt: 0 });
    this.deform = this.material(deformationFragment, { uVelocity: null, uPrevious: null, uFieldTexel: this.dyeTexel,
      uSize: new THREE.Vector2(width, height), uDt: 0, uMaxOffset: Math.min(22, width * .045) });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.splat);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.reset();
  }

  private target(w: number, h: number, filter: THREE.MinificationTextureFilter = THREE.NearestFilter) {
    const target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat,
      minFilter: filter, magFilter: filter as THREE.MagnificationTextureFilter, depthBuffer: false, stencilBuffer: false });
    target.texture.colorSpace = THREE.NoColorSpace;
    this.targets.push(target);
    return target;
  }
  private pair(w: number, h: number, filter?: THREE.MinificationTextureFilter): Pair { return { read: this.target(w, h, filter), write: this.target(w, h, filter) }; }
  private material(fragmentShader: string, values: Record<string, unknown>) {
    const uniforms: Record<string, THREE.IUniform> = { uTexel: { value: this.texel } };
    for (const [key, value] of Object.entries(values)) uniforms[key] = { value };
    const material = new THREE.ShaderMaterial({ vertexShader: fluidVertex, fragmentShader, uniforms,
      depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
    this.materials.push(material);
    return material;
  }
  private pass(material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.camera);
  }

  reset() {
    const previous = this.renderer.getRenderTarget();
    this.renderer.getViewport(this.viewport);
    this.renderer.getClearColor(this.clearColor);
    const alpha = this.renderer.getClearAlpha();
    this.renderer.setClearColor(0, 0);
    for (const target of this.targets) { this.renderer.setRenderTarget(target); this.renderer.clear(); }
    this.renderer.setRenderTarget(previous);
    this.renderer.setViewport(this.viewport);
    this.renderer.setClearColor(this.clearColor, alpha);
  }

  get texture() { return this.dye.read.texture; }
  get deformationTexture() { return this.deformation.read.texture; }
  get velocityTexture() { return this.velocity.read.texture; }
  /** Simulation texel (velocity is stored in texels per second). */
  get velocityTexel() { return this.texel; }

  step(dt: number, splats: FluidSplat[]) {
    const previous = this.renderer.getRenderTarget();
    this.renderer.getViewport(this.viewport);
    try {
      for (const point of splats) {
        const u = this.splat.uniforms;
        u.uPoint.value.set(point.x, point.y);
        const limit = fluidTuning.maximumImpulse;
        u.uValue.value.set(THREE.MathUtils.clamp(point.dx * fluidTuning.velocityImpulse / this.texel.x, -limit, limit),
          THREE.MathUtils.clamp(point.dy * fluidTuning.velocityImpulse / this.texel.y, -limit, limit), 0);
        u.uInput.value = this.velocity.read.texture;
        this.pass(this.splat, this.velocity.write); swap(this.velocity);
        const w = point.w ?? 1;
        u.uValue.value.set(.2 * w, .5 * w, .8 * w);
        u.uInput.value = this.dye.read.texture;
        this.pass(this.splat, this.dye.write); swap(this.dye);
      }
      // Freeze the RHS, then solve the implicit diffusion equation in four
      // iterations. The source is never overwritten by the ping-pong solve.
      const diffusion = this.viscosity.uniforms;
      diffusion.uOriginal.value = this.velocity.read.texture;
      diffusion.uVelocity.value = this.velocity.read.texture;
      diffusion.uViscosity.value = 0;
      this.pass(this.viscosity, this.viscousSource);
      diffusion.uOriginal.value = this.viscousSource.texture;
      // Thin, water-like: low viscosity (was 90 — syrupy).
      // Thicker water: damps grid-scale swirls (fine ribs) without losing the flow.
      diffusion.uViscosity.value = dt * 55;
      for (let i = 0; i < 2; i++) {
        diffusion.uVelocity.value = this.velocity.read.texture;
        this.pass(this.viscosity, this.velocity.write); swap(this.velocity);
      }
      this.curlPass.uniforms.uVelocity.value = this.velocity.read.texture;
      this.pass(this.curlPass, this.curl);
      this.vorticity.uniforms.uVelocity.value = this.velocity.read.texture;
      this.vorticity.uniforms.uCurl.value = this.curl.texture;
      this.vorticity.uniforms.uDt.value = dt;
      this.pass(this.vorticity, this.velocity.write); swap(this.velocity);
      this.divergencePass.uniforms.uVelocity.value = this.velocity.read.texture;
      this.pass(this.divergencePass, this.divergence);
      this.pressurePass.uniforms.uDivergence.value = this.divergence.texture;
      for (let i = 0; i < 5; i++) {
        this.pressurePass.uniforms.uPressure.value = this.pressure.read.texture;
        this.pass(this.pressurePass, this.pressure.write); swap(this.pressure);
      }
      this.gradientPass.uniforms.uPressure.value = this.pressure.read.texture;
      this.gradientPass.uniforms.uVelocity.value = this.velocity.read.texture;
      this.pass(this.gradientPass, this.velocity.write); swap(this.velocity);
      const u = this.advect.uniforms;
      u.uDt.value = dt;
      u.uVelocity.value = this.velocity.read.texture;
      u.uInput.value = this.velocity.read.texture;
      u.uInputTexel.value = this.texel;
      // Water keeps its momentum a little longer (was 2.8).
      u.uDissipation.value = Math.exp(-dt * 1.4);
      this.pass(this.advect, this.velocity.write); swap(this.velocity);
      this.deform.uniforms.uVelocity.value = this.velocity.read.texture;
      this.deform.uniforms.uPrevious.value = this.deformation.read.texture;
      this.deform.uniforms.uDt.value = dt;
      this.pass(this.deform, this.deformation.write); swap(this.deformation);
      u.uVelocity.value = this.velocity.read.texture;
      u.uInput.value = this.dye.read.texture;
      u.uInputTexel.value = this.dyeTexel;
      // Dye lingers as the colour trail (rate tunable in the ?debug panel).
      u.uDissipation.value = Math.exp(-dt * hoverLook.trailFade);
      this.pass(this.advect, this.dye.write); swap(this.dye);
    } finally {
      this.renderer.setRenderTarget(previous);
      this.renderer.setViewport(this.viewport);
    }
  }

  dispose() {
    for (const target of this.targets) target.dispose();
    for (const material of this.materials) material.dispose();
    this.quad.geometry.dispose();
    this.scene.clear();
  }
}
