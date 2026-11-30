import { fluidTuning } from "./fluidTuning";

// Adapted from Ksenia Kondrashova's MIT-licensed WebGL liquid masking.
// https://codepen.io/ksenia-k/pen/dyaeGgO
// Full attribution/license: third-party-licenses/ksenia-liquid-mask.txt
export const fluidVertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv=uv; gl_Position=vec4(position.xy,0.,1.); }
`;

const header = /* glsl */ `
varying vec2 vUv;
uniform vec2 uTexel;
`;

export const splatFragment = header + /* glsl */ `
uniform sampler2D uInput;
uniform vec2 uPoint;
uniform vec3 uValue;
uniform float uAspect, uRadius;
void main() {
  vec2 p=vUv-uPoint; p.x*=uAspect;
  vec3 value=texture2D(uInput,vUv).xyz+exp2(-dot(p,p)/uRadius)*uValue;
  gl_FragColor=vec4(value,1.);
}
`;

export const divergenceFragment = header + /* glsl */ `
uniform sampler2D uVelocity;
void main() {
  float l=texture2D(uVelocity,vUv-vec2(uTexel.x,0)).x;
  float r=texture2D(uVelocity,vUv+vec2(uTexel.x,0)).x;
  float b=texture2D(uVelocity,vUv-vec2(0,uTexel.y)).y;
  float t=texture2D(uVelocity,vUv+vec2(0,uTexel.y)).y;
  vec2 c=texture2D(uVelocity,vUv).xy;
  if(vUv.x<uTexel.x) l=-c.x;
  if(vUv.x>1.-uTexel.x) r=-c.x;
  if(vUv.y<uTexel.y) b=-c.y;
  if(vUv.y>1.-uTexel.y) t=-c.y;
  gl_FragColor=vec4(.5*(r-l+t-b),0.,0.,1.);
}
`;

export const pressureFragment = header + /* glsl */ `
uniform sampler2D uPressure, uDivergence;
void main() {
  float l=texture2D(uPressure,vUv-vec2(uTexel.x,0)).x;
  float r=texture2D(uPressure,vUv+vec2(uTexel.x,0)).x;
  float b=texture2D(uPressure,vUv-vec2(0,uTexel.y)).x;
  float t=texture2D(uPressure,vUv+vec2(0,uTexel.y)).x;
  float divergence=texture2D(uDivergence,vUv).x;
  gl_FragColor=vec4((l+r+b+t-divergence)*.25,0.,0.,1.);
}
`;

export const gradientFragment = header + /* glsl */ `
uniform sampler2D uPressure, uVelocity;
void main() {
  float l=texture2D(uPressure,vUv-vec2(uTexel.x,0)).x;
  float r=texture2D(uPressure,vUv+vec2(uTexel.x,0)).x;
  float b=texture2D(uPressure,vUv-vec2(0,uTexel.y)).x;
  float t=texture2D(uPressure,vUv+vec2(0,uTexel.y)).x;
  vec2 velocity=texture2D(uVelocity,vUv).xy-vec2(r-l,t-b)*.5;
  gl_FragColor=vec4(velocity,0.,1.);
}
`;

export const advectionFragment = header + /* glsl */ `
uniform sampler2D uVelocity, uInput;
uniform vec2 uInputTexel;
uniform float uDt, uDissipation;
// Manual bilinear sampling also works with nearest-filtered half-float fields.
vec4 bilinear(sampler2D field, vec2 uv, vec2 texel) {
  vec2 p=uv/texel-.5, cell=floor(p), f=fract(p);
  vec4 a=texture2D(field,(cell+vec2(.5,.5))*texel);
  vec4 b=texture2D(field,(cell+vec2(1.5,.5))*texel);
  vec4 c=texture2D(field,(cell+vec2(.5,1.5))*texel);
  vec4 d=texture2D(field,(cell+vec2(1.5,1.5))*texel);
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
void main() {
  vec2 velocity=bilinear(uVelocity,vUv,uTexel).xy;
  vec2 previous=vUv-uDt*velocity*uTexel;
  gl_FragColor=vec4(bilinear(uInput,previous,uInputTexel).xyz*uDissipation,1.);
}
`;

// Implicit viscosity diffuses neighboring velocities before projection. This
// suppresses small eddies while preserving a coherent, heavy pull.
export const viscosityFragment = header + /* glsl */ `
uniform sampler2D uVelocity, uOriginal;
uniform float uViscosity;
void main() {
  vec2 neighbors=texture2D(uVelocity,vUv-vec2(uTexel.x,0)).xy
    +texture2D(uVelocity,vUv+vec2(uTexel.x,0)).xy
    +texture2D(uVelocity,vUv-vec2(0,uTexel.y)).xy
    +texture2D(uVelocity,vUv+vec2(0,uTexel.y)).xy;
  gl_FragColor=vec4((texture2D(uOriginal,vUv).xy+uViscosity*neighbors)/(1.+4.*uViscosity),0.,1.);
}
`;

export const curlFragment = header + /* glsl */ `
uniform sampler2D uVelocity;
void main() {
  float l=texture2D(uVelocity,vUv-vec2(uTexel.x,0)).y;
  float r=texture2D(uVelocity,vUv+vec2(uTexel.x,0)).y;
  float b=texture2D(uVelocity,vUv-vec2(0,uTexel.y)).x;
  float t=texture2D(uVelocity,vUv+vec2(0,uTexel.y)).x;
  gl_FragColor=vec4(.5*(r-l-t+b),0.,0.,1.);
}
`;

export const vorticityFragment = header + /* glsl */ `
uniform sampler2D uVelocity, uCurl;
uniform float uDt;
void main() {
  float l=texture2D(uCurl,vUv-vec2(uTexel.x,0)).x;
  float r=texture2D(uCurl,vUv+vec2(uTexel.x,0)).x;
  float b=texture2D(uCurl,vUv-vec2(0,uTexel.y)).x;
  float t=texture2D(uCurl,vUv+vec2(0,uTexel.y)).x;
  float c=texture2D(uCurl,vUv).x;
  vec2 force=.5*vec2(abs(t)-abs(b),abs(r)-abs(l));
  // Stronger confinement: swirling eddies, like water (was .65).
  force=force/(length(force)+.0001)*c*1.8; force.y*=-1.;
  vec2 velocity=texture2D(uVelocity,vUv).xy+force*uDt;
  gl_FragColor=vec4(clamp(velocity,vec2(-1500.),vec2(1500.)),0.,1.);
}
`;

// Advected inverse deformation map: the accumulated flow moves the SVG
// coordinates themselves. Content coordinates are never changed.
export const deformationFragment = header + /* glsl */ `
uniform sampler2D uVelocity, uPrevious;
uniform vec2 uFieldTexel, uSize;
uniform float uDt, uMaxOffset;
vec4 bilinear(sampler2D field, vec2 uv, vec2 texel) {
  vec2 p=uv/texel-.5, cell=floor(p), f=fract(p);
  vec4 a=texture2D(field,(cell+vec2(.5,.5))*texel);
  vec4 b=texture2D(field,(cell+vec2(1.5,.5))*texel);
  vec4 c=texture2D(field,(cell+vec2(.5,1.5))*texel);
  vec4 d=texture2D(field,(cell+vec2(1.5,1.5))*texel);
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
void main() {
  vec2 travel=bilinear(uVelocity,vUv,uTexel).xy*uTexel*uDt;
  vec2 previous=vUv-travel;
  vec2 center=bilinear(uPrevious,previous,uFieldTexel).xy;
  vec2 neighbors=(bilinear(uPrevious,previous+vec2(uFieldTexel.x*2.,0),uFieldTexel).xy
    +bilinear(uPrevious,previous-vec2(uFieldTexel.x*2.,0),uFieldTexel).xy
    +bilinear(uPrevious,previous+vec2(0,uFieldTexel.y*2.),uFieldTexel).xy
    +bilinear(uPrevious,previous-vec2(0,uFieldTexel.y*2.),uFieldTexel).xy)*.25;
  // Less smoothing (was 18) so small ripples survive in the moving edge.
  vec2 deformation=mix(center,neighbors,1.-exp(-uDt*8.))*exp(-uDt*1.1)+travel*1.8;
  float distance=length(deformation*uSize);
  deformation*=min(1.,uMaxOffset/max(distance,.0001));
  gl_FragColor=vec4(deformation,0.,1.);
}
`;


// Scene lens (shared by the resting lens pass and the hover compositor so the
// takeover matches): a soft lens blur that ramps up toward the top and bottom
// of the frame. (uLensK is kept for tuning but currently unused.)
const sceneLensGlsl = /* glsl */ `
uniform float uAspect, uLensK, uLensBlur;
vec3 lensScene(sampler2D tex, vec2 uv, vec2 texel) {
  vec2 c=vec2(.54,.5);
  vec2 d=(uv-c)*vec2(uAspect,1.);
  // No barrel bend: the scene is sampled straight through (blur only).
  vec2 src=uv;
  float r=uLensBlur*smoothstep(.16,.5,abs(uv.y-.5));
  vec2 lo=texel*.5, hi=1.-texel*.5;
  vec3 col=texture2D(tex,clamp(src,lo,hi)).rgb*.2;
  col+=(texture2D(tex,clamp(src+vec2(0,r),lo,hi)).rgb+texture2D(tex,clamp(src-vec2(0,r),lo,hi)).rgb)*.16;
  col+=(texture2D(tex,clamp(src+vec2(0,2.*r),lo,hi)).rgb+texture2D(tex,clamp(src-vec2(0,2.*r),lo,hi)).rgb)*.12;
  col+=(texture2D(tex,clamp(src+vec2(r*.7),lo,hi)).rgb+texture2D(tex,clamp(src-vec2(r*.7),lo,hi)).rgb)*.12;
  return col;
}
`;

export const sceneLensFragment = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uScene;
uniform vec2 uSceneTexel;
${sceneLensGlsl}
void main() { gl_FragColor=vec4(lensScene(uScene,vUv,uSceneTexel),1.); }
`;

export const fluidMaskFragment = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uDye, uDeformation, uSdf, uScene;
uniform vec2 uSize, uSdfTexel, uFocus, uSceneTexel;
uniform vec3 uTrails[8];
uniform float uZoom, uOpacity, uFade, uTime, uFocusRadius;
${sceneLensGlsl}
uniform vec3 uIdle; // resting drift (viewBox units) + breathing scale, see cutoutIdle.ts
// Undo the resting SVG's idle transform so the compositor's shape sits exactly
// where the SVG was the instant hover takes over: q = (m - c - t) / s + c.
vec2 idleInverse(vec2 point) {
  vec2 centre=vec2(50.,${(31.1 + (246 * 0.153846) / 2).toFixed(4)});
  vec2 m=vec2(point.x,1.-point.y)*100.;
  m=(m-centre-uIdle.xy)/uIdle.z+centre;
  return vec2(m.x,100.-m.y)/100.;
}
float distanceSample(vec2 uv) {
  vec2 encoded=texture2D(uSdf,uv).rg;
  return ((encoded.r*65280.+encoded.g*255.)/65535.*2.-1.)*256.;
}
// CSS distance and counter identity for a point in the DEFORMED mask. None of
// these sampling coordinates are ever used to sample the scene behind it.
vec2 shapeDistance(vec2 point) {
  vec2 local=(vec2(point.x,1.-point.y)-vec2(.1,.311))/vec2(.8,.37846116);
  vec2 uv=vec2(local.x,1.-local.y), clamped=clamp(uv,vec2(0),vec2(1));
  float sourceDistance=distanceSample(clamped);
  vec2 stepSize=uSdfTexel*3.;
  vec2 gradient=vec2(
    distanceSample(clamped+vec2(stepSize.x,0))-distanceSample(clamped-vec2(stepSize.x,0)),
    distanceSample(clamped+vec2(0,stepSize.y))-distanceSample(clamped-vec2(0,stepSize.y)));
  vec2 displaySize=uSize*vec2(.8,.37846116)*uZoom;
  vec2 pixelScale=displaySize*uSdfTexel;
  float scale=length(gradient)>.0001 ? length(gradient)/length(gradient/pixelScale) : min(pixelScale.x,pixelScale.y);
  float d=sourceDistance*scale+length((uv-clamped)*displaySize);
  return vec2(d,texture2D(uSdf,clamped).b);
}
float contourField(vec2 point,float activity) {
  vec2 shape=shapeDistance(point);
  return shape.x-mix(24.,4.,shape.y)*activity*uZoom;
}
void main() {
  vec2 materialUv=(vUv-vec2(.54,.5))/uZoom+vec2(.54,.5);
  float localWeight=1.-smoothstep(uFocusRadius*.35,uFocusRadius,length((materialUv-uFocus)*uSize));
  // Colour reaches well beyond the deformation footprint (broad heat halo).
  float colorWeight=1.-smoothstep(uFocusRadius*.7,uFocusRadius*2.8,length((materialUv-uFocus)*uSize));
  for(int i=0;i<8;i++) {
    float age=max(0.,uTime-uTrails[i].z);
    float life=1.-smoothstep(.35,${fluidTuning.trailSeconds.toFixed(1)},age);
    float distance=length((materialUv-uTrails[i].xy)*uSize);
    float wake=(1.-smoothstep(uFocusRadius*.15,uFocusRadius*.7,distance))*life;
    localWeight=1.-(1.-localWeight)*(1.-wake);
    float colorWake=(1.-smoothstep(uFocusRadius*.35,uFocusRadius*2.4,distance))*life;
    colorWeight=1.-(1.-colorWeight)*(1.-colorWake);
  }
  vec2 deformation=texture2D(uDeformation,materialUv).xy*uFade*localWeight;
  vec2 blur=vec2(10.)/uSize;
  vec3 dye=max((texture2D(uDye,materialUv).rgb*2.
    +texture2D(uDye,materialUv+vec2(blur.x,0)).rgb
    +texture2D(uDye,materialUv-vec2(blur.x,0)).rgb
    +texture2D(uDye,materialUv+vec2(0,blur.y)).rgb
    +texture2D(uDye,materialUv-vec2(0,blur.y)).rgb)/6.,vec3(0));
  float rawDensity=max(dye.r,max(dye.g,dye.b));
  float density=rawDensity*localWeight;
  float activity=clamp(1.-exp(-density*3.)+length(deformation*uSize)/100.,0.,1.)*uFade*localWeight;

  // A smooth magnifying barrel lens bends the CUTOUT coordinates only.
  vec2 lens=(materialUv-uFocus)*uSize/uFocusRadius;
  float radius2=dot(lens,lens);
  // A broad, smooth lens avoids density-driven ripples in the silhouette.
  float lensStrength=localWeight*uFade*(1.-exp(-density*1.5));
  float barrel=-.52*exp(-radius2*1.6)*lensStrength;
  vec2 warped=idleInverse(uFocus+(materialUv-uFocus)*(1.+barrel)-deformation);

  // Spectrally separate the displaced silhouette, not the background footage.
  vec2 direction=normalize(deformation*uSize+lens*20.+vec2(.0001));
  float colorActivity=clamp(1.-exp(-rawDensity*2.5)+length(deformation*uSize)/100.,0.,1.)*uFade*colorWeight;
  float separation=(5.+7.*clamp(length(deformation*uSize)/60.,0.,1.))*colorActivity;
  vec2 chroma=direction*separation/uSize;
  float red=contourField(warped+chroma,activity);
  float green=contourField(warped,activity);
  float blue=contourField(warped-chroma,activity);
  vec3 field=vec3(red,green,blue);
  // Crisp ~1px edge matching the resting SVG (no blur filter) — no takeover snap.
  vec3 aa=max(vec3(uZoom),fwidth(field)); // ~1px, like the browser's unblurred SVG edge
  vec3 coverage=1.-smoothstep(-aa,aa,field);
  // Broad heat lip: ~3.5× the original width with a soft falloff, and a colour
  // ramp spanning ~44px of distance (originally ~13) so all hues read as bands, not a line.
  float rim=exp(-pow(abs(green)/(34.*uZoom),1.05))*colorActivity;
  float temperature=clamp((green/uZoom+22.)/60.+.04*sin(density),0.,1.);
  // yellow → orange → pink → violet across the band.
  vec3 heat=mix(vec3(1.,.92,.12),vec3(1.,.22,.015),smoothstep(0.,.35,temperature));
  heat=mix(heat,vec3(.98,.07,.58),smoothstep(.3,.66,temperature));
  heat=mix(heat,vec3(.46,.14,.96),smoothstep(.66,1.,temperature));

  // One unshifted RGB sample: the scene remains optically unchanged even in
  // the active region. Only RGB coverage at the moving mask edge separates.
  vec3 content=lensScene(uScene,vUv,uSceneTexel);
  float heatAlpha=clamp(rim*.72,0.,.72)*uOpacity;
  vec3 plateAlpha=(1.-coverage)*uOpacity;
  vec3 color=heat*heatAlpha+(plateAlpha+content*(1.-plateAlpha))*(1.-heatAlpha);
  gl_FragColor=vec4(color,1.);
}
`;
