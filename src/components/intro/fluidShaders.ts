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
  // Soft-normalised (÷(|f|+1), as in the atelier sim) and gentle: hard
  // normalisation at the 128px grid made cell-sized (~9px) swirls that printed
  // as fine ribs along the edge and colour band.
  force=force/(length(force)+1.)*c*.6; force.y*=-1.;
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
  // The silhouette only drifts a little with the flow (water moves through
  // the cutout; it doesn't drag the shape). Refraction and the bulge do the rest.
  vec2 deformation=mix(center,neighbors,1.-exp(-uDt*18.))*exp(-uDt*1.6)+travel*.4;
  float distance=length(deformation*uSize);
  deformation*=min(1.,uMaxOffset/max(distance,.0001));
  gl_FragColor=vec4(deformation,0.,1.);
}
`;


// Scene lens (shared by the resting lens pass and the hover compositor so the
// takeover matches): a soft lens blur that ramps up toward the top and bottom
// of the frame. (uLensK is kept for tuning but currently unused.)
const sceneLensGlsl = /* glsl */ `
uniform float uAspect, uLensK, uLensBlur, uBaseBlur;
uniform float uEdgeBlur, uEdgeRadius, uEdgeSmooth, uEdgeDispersion, uMotion, uMotionBlur;
uniform vec2 uViewSize;
vec3 lensScene(sampler2D tex, vec2 uv, vec2 texel) {
  vec2 lo=texel*.5, hi=1.-texel*.5;
  // Edge lens smear (after Atelier's sphere-gallery lens blur): toward the
  // frame edges each pixel is smeared along the ray to the centre, with R/B
  // spread apart; scroll speed (uMotion) pulls the clear zone in and adds smear.
  vec2 toCenter=uv-.5;
  float edgeRadius=uEdgeRadius*(1.-.7*uMotion);
  float mask=smoothstep(edgeRadius,edgeRadius+uEdgeSmooth,length(toCenter));
  float amount=mask*mask*uEdgeBlur+mask*uMotion*uMotionBlur;
  if(amount>.002) {
    vec3 col=vec3(0.);
    float total=0.;
    // Per-pixel jitter: fixed steps repeat thin bright details as rows of
    // ghost lines; jittered steps integrate into a smooth (grainy) smear.
    float jitter=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
    for(int i=0;i<12;i++) {
      float p=(float(i)+jitter)/12.;
      float w=1.-p*.6;
      float scale=1.-amount*p;
      float spread=uEdgeDispersion*amount*p;
      col.r+=texture2D(tex,clamp(.5+toCenter*(scale+spread),lo,hi)).r*w;
      col.g+=texture2D(tex,clamp(.5+toCenter*scale,lo,hi)).g*w;
      col.b+=texture2D(tex,clamp(.5+toCenter*(scale-spread),lo,hi)).b*w;
      total+=w;
    }
    return col/total;
  }
  // Centre: only the light uniform rest blur (one read when sub-pixel).
  vec2 radius=uBaseBlur/uViewSize+vec2(uLensBlur*.5,uLensBlur)*smoothstep(.16,.5,abs(uv.y-.5));
  if(max(radius.x*uViewSize.x,radius.y*uViewSize.y)<.35) return texture2D(tex,clamp(uv,lo,hi)).rgb;
  vec3 col=vec3(0.);
  for(int i=0;i<10;i++) {
    float a=float(i)*2.39996;
    vec2 o=vec2(cos(a),sin(a))*sqrt((float(i)+.5)/10.)*radius;
    col+=texture2D(tex,clamp(uv+o,lo,hi)).rgb;
  }
  return col/10.;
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
uniform sampler2D uDye, uDeformation, uSdf, uScene, uVelocity;
uniform vec2 uSize, uSdfTexel, uFocus, uSceneTexel, uVelocityTexel;
uniform vec3 uTrails[8];
uniform float uZoom, uOpacity, uFade, uTime, uFocusRadius;
uniform float uRefract, uRefractLimit, uLensBulge, uExitWobble, uShapeFlow, uEdgeChroma, uScrollSpeed, uScrollGlow;
uniform float uHoverBlur, uChroma, uEdgeSoft, uHeatWidth, uHeatOpacity, uHeatBlur, uDither;
uniform float uSceneLens, uInnerBlur, uHeatReach, uScrollHeat, uScrollCalm;
uniform float uColorRamp;
uniform float uSwell, uRestEdge, uTrailOpacity, uTrailReach, uScrollNoise, uHeatGrain;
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
// The SDF is 16-bit, split across R (high byte) and G (low byte). Hardware
// bilinear filtering blends the bytes separately, which garbles the value
// wherever the low byte wraps — along iso-lines parallel to the edge, which
// printed as faint lines in the colour band. So read exact texels (texel
// centres return unfiltered values) and blend AFTER decoding.
float decodeTexel(vec2 cell) {
  vec2 encoded=texture2D(uSdf,(cell+.5)*uSdfTexel).rg;
  return ((encoded.r*65280.+encoded.g*255.)/65535.*2.-1.)*256.;
}
float distanceSample(vec2 uv) {
  vec2 p=uv/uSdfTexel-.5, cell=floor(p), f=fract(p);
  return mix(mix(decodeTexel(cell),decodeTexel(cell+vec2(1,0)),f.x),
    mix(decodeTexel(cell+vec2(0,1)),decodeTexel(cell+vec2(1,1)),f.x),f.y);
}
// Unfiltered nearest texel: enough for the wide gradient estimate.
float distanceNearest(vec2 uv) { return decodeTexel(floor(uv/uSdfTexel)); }
// CSS distance and counter identity for a point in the DEFORMED mask. None of
// these sampling coordinates are ever used to sample the scene behind it.
vec2 shapeDistance(vec2 point) {
  vec2 local=(vec2(point.x,1.-point.y)-vec2(.1,.311))/vec2(.8,.37846116);
  vec2 uv=vec2(local.x,1.-local.y), clamped=clamp(uv,vec2(0),vec2(1));
  float sourceDistance=distanceSample(clamped);
  vec2 stepSize=uSdfTexel*3.;
  vec2 gradient=vec2(
    distanceNearest(clamped+vec2(stepSize.x,0))-distanceNearest(clamped-vec2(stepSize.x,0)),
    distanceNearest(clamped+vec2(0,stepSize.y))-distanceNearest(clamped-vec2(0,stepSize.y)));
  vec2 displaySize=uSize*vec2(.8,.37846116)*uZoom;
  vec2 pixelScale=displaySize*uSdfTexel;
  float scale=length(gradient)>.0001 ? length(gradient)/length(gradient/pixelScale) : min(pixelScale.x,pixelScale.y);
  float d=sourceDistance*scale+length((uv-clamped)*displaySize);
  return vec2(d,texture2D(uSdf,clamped).b);
}
float contourField(vec2 point,float activity) {
  vec2 shape=shapeDistance(point);
  return shape.x-mix(1.,.3,shape.y)*uSwell*activity*uZoom;
}
void main() {
  vec2 materialUv=(vUv-vec2(.54,.5))/uZoom+vec2(.54,.5);
  float localWeight=1.-smoothstep(uFocusRadius*.35,uFocusRadius,length((materialUv-uFocus)*uSize));
  // Colour reaches well beyond the deformation footprint (broad heat halo).
  float colorWeight=1.-smoothstep(uFocusRadius*.5*uHeatReach,uFocusRadius*2.*uHeatReach,length((materialUv-uFocus)*uSize));
  for(int i=0;i<8;i++) {
    float age=max(0.,uTime-uTrails[i].z);
    float life=1.-smoothstep(.35,${fluidTuning.trailSeconds.toFixed(1)},age);
    float distance=length((materialUv-uTrails[i].xy)*uSize);
    float wake=(1.-smoothstep(uFocusRadius*.15,uFocusRadius*.7,distance))*life;
    localWeight=1.-(1.-localWeight)*(1.-wake);
    float colorWake=(1.-smoothstep(uFocusRadius*.25*uHeatReach,uFocusRadius*1.6*uHeatReach,distance))*life;
    colorWeight=1.-(1.-colorWeight)*(1.-colorWake);
  }
  // The outline is shaped by the smooth lens; the fluid's own deformation
  // only contributes a little (uShapeFlow) — fluid detail printed as ripples.
  vec2 deformation=texture2D(uDeformation,materialUv).xy*uFade*localWeight*uShapeFlow;
  // Dye is read as one wide, soft disk (~36px): advection on the coarse
  // velocity grid leaves cell-sized creases in the dye, and anything that
  // reads it sharply (colour strength, trails) shows them as stripes.
  vec2 dyeR=vec2(36.)/uSize;
  float smoothDye=max(texture2D(uDye,materialUv).b,0.)*.16;
  for(int i=0;i<12;i++) {
    float a=float(i)*2.39996;
    vec2 o=vec2(cos(a),sin(a))*sqrt((float(i)+.5)/12.)*dyeR;
    smoothDye+=max(texture2D(uDye,materialUv+o).b,0.)*.07;
  }
  float rawDensity=smoothDye;
  float density=rawDensity*localWeight;
  float activity=clamp(1.-exp(-density*3.)+length(deformation*uSize)/100.,0.,1.)*uFade*localWeight;

  // Water: refraction from the local flow (atelier-style velocity
  // distortion), feeding the bulge lens below.
  vec2 lens=(materialUv-uFocus)*uSize/uFocusRadius;
  // Flow is smoothed over ~3 grid cells so grid-scale detail never reaches
  // the silhouette (it showed up as fine ribs).
  vec2 blurV=uVelocityTexel*3.;
  vec2 flow=(texture2D(uVelocity,materialUv).xy*2.
    +texture2D(uVelocity,materialUv+vec2(blurV.x,0)).xy+texture2D(uVelocity,materialUv-vec2(blurV.x,0)).xy
    +texture2D(uVelocity,materialUv+vec2(0,blurV.y)).xy+texture2D(uVelocity,materialUv-vec2(0,blurV.y)).xy
    +(texture2D(uVelocity,materialUv+blurV).xy+texture2D(uVelocity,materialUv-blurV).xy
    +texture2D(uVelocity,materialUv+vec2(blurV.x,-blurV.y)).xy+texture2D(uVelocity,materialUv-vec2(blurV.x,-blurV.y)).xy)*.5)/8.;
  vec2 flowPx=flow*uVelocityTexel*uSize; // px per second
  float speed=length(flowPx);
  float wet=clamp(speed/700.,0.,1.)*uFade*localWeight;
  vec2 refractPx=flowPx/(1.+speed/max(uRefractLimit,1.))*uRefract;
  // No circular ripples: the water reads as a smooth bulge/lens around the
  // cursor plus a little flow refraction. As the hover eases out the bulge
  // wobbles gently (a damped breath, not rings) before settling.
  vec2 rippleUv=refractPx*wet/uSize;
  float exitEnv=clamp(uFade*(1.-uFade)*4.,0.,1.);
  float wobble=1.+uExitWobble*exitEnv*sin(uTime*4.2);
  float lensStrength=localWeight*uFade*wobble;
  // uScrollCalm → 0 once scrolling starts: no bulge bending the scene zoom.
  float barrel=-uLensBulge*exp(-dot(lens,lens)*1.1)*lensStrength*uScrollCalm;
  vec2 warped=idleInverse(uFocus+(materialUv-uFocus)*(1.+barrel)-deformation);

  // Spectrally separate the displaced silhouette, not the background footage.
  vec2 direction=normalize(deformation*uSize+lens*20.+vec2(.0001));
  float colorActivity=clamp(1.-exp(-rawDensity*uColorRamp)+length(deformation*uSize)/100.,0.,1.)*uFade*colorWeight;
  // A 5–12px RGB split of the outline read as a thin magenta/green line just
  // inside the cutout once the colour went soft; keep it to a faint fringe.
  float separation=uEdgeChroma*colorActivity;
  vec2 chroma=direction*separation/uSize;
  // Each contourField is 5 SDF reads: only split R/B when the split is visible.
  float green=contourField(warped,activity);
  // Fades the split in (no switch-on contour); skipped where it's ~0.
  float split=smoothstep(.15,.45,separation*uZoom);
  float red=green, blue=green;
  if(split>0.) {
    red=mix(green,contourField(warped+chroma,activity),split);
    blue=mix(green,contourField(warped-chroma,activity),split);
  }
  vec3 field=vec3(red,green,blue);
  float soften=uEdgeSoft*max(activity,wet)*uZoom;
  // Gaussian edge (logistic ≈ normal CDF), matching the resting SVG's
  // feGaussianBlur of the same σ, plus extra softness while active.
  vec3 sigma=max(vec3(uRestEdge*uZoom+soften),max(vec3(uZoom),fwidth(field))*.6);
  vec3 coverage=1./(1.+exp(1.702*field/sigma));

  // Heat sits on the OUTSIDE of the cutout only (the plate side, field > 0),
  // hugging the edge; the inside is left to the lens. Scrolling ramps it up.
  float heatWidth=uHeatWidth*(1.+.45*uScrollHeat)*uZoom;
  // The colour lives in a band around the edge. Its limits are SMOOTH
  // windows: hard on/off cutoffs left faint heat-coloured lines (orange just
  // inside, magenta further out) that the grain broke into dashes.
  float colourBand=heatWidth*max(5.,uTrailReach*5.);
  float band=smoothstep(-heatWidth*1.6,-heatWidth*1.,green)*(1.-smoothstep(colourBand*.8,colourBand,green));
  // Colour reads a blurred distance so the field's centre-line crease (the
  // medial ridge inside each counter) doesn't print as a bright seam; blended
  // in by the same window so there is no switch-on line.
  float soft=green;
  if(band>0.) {
    vec2 r=vec2(uHeatWidth*.35)/uSize;
    float blurred=(green*2.+contourField(warped+vec2(r.x,0),activity)+contourField(warped-vec2(r.x,0),activity)
      +contourField(warped+vec2(0,r.y),activity)+contourField(warped-vec2(0,r.y),activity))/6.;
    soft=mix(green,blurred,band);
  }
  float outside=max(soft,0.);
  // Mostly outside, but it bleeds a short soft way into the opening so there
  // is no hard start at the edge.
  float bleed=exp(-pow(max(-soft,0.)/(heatWidth*.4),2.));
  float rim=exp(-pow(outside/heatWidth,uHeatBlur))*bleed*colorActivity*band;
  // Starts warm orange right at the edge (yellow reads too pale on the white
  // plate), cooling to pink and violet further out.
  float temperature=clamp(.3+outside/(heatWidth*1.7),0.,1.);
  temperature=temperature*temperature*(3.-2.*temperature);
  // yellow → orange → pink → violet, one continuous blend between 4 keys.
  vec3 k0=vec3(1.,.86,.2), k1=vec3(1.,.36,.1), k2=vec3(.98,.24,.62), k3=vec3(.5,.26,.98);
  float t3=temperature*3.;
  vec3 heat=mix(mix(k0,k1,clamp(t3,0.,1.)),mix(k2,k3,clamp(t3-2.,0.,1.)),smoothstep(.6,2.4,t3));
  heat=mix(heat,k1*.5+k2*.5,(1.-abs(t3-1.5)/1.5)*.25);

  // The wake: colour carried by the advected dye itself, so trails curl and
  // fade like smoke on the plate instead of following stamped circles.
  float trailDye=smoothDye*.25; // same strength as the old red-channel read
  float trail=(1.-exp(-trailDye*2.2))*uTrailOpacity*exp(-outside/(heatWidth*uTrailReach))
    *bleed*smoothstep(0.,.25,uFade)*band;
  // Scrolling deeper ramps the colour up; scrolling FAST also makes it glow.
  float glow=uScrollSpeed*uScrollGlow;
  heat=min(heat*(1.+.3*glow),vec3(1.));
  float heatAlpha=clamp(max(rim*uHeatOpacity,trail)*(1.+uScrollHeat)*(1.+.7*glow),0.,.97)*uOpacity;
  vec3 plateAlpha=(1.-coverage)*uOpacity;

  // The scene is only sampled where it shows through (most of the screen is
  // opaque plate): refracted, lens-magnified, and blurred by the water.
  vec3 content=vec3(1.);
  if(min(plateAlpha.r,min(plateAlpha.g,plateAlpha.b))<.997) {
    vec2 sceneUv=vUv-rippleUv*uZoom*1.4;
    // Magnifying water lens on the scene, centred on the cursor and only
    // while hovered (the resting scene is never bent).
    vec2 screenFocus=(uFocus-vec2(.54,.5))*uZoom+vec2(.54,.5);
    vec2 fromFocus=(sceneUv-screenFocus)*uSize;
    float lensMask=localWeight*uFade*wobble*uOpacity*uScrollCalm;
    float lensRadius=uFocusRadius*uZoom*1.1;
    float sceneLens=uSceneLens*exp(-dot(fromFocus,fromFocus)/(lensRadius*lensRadius))*lensMask;
    sceneUv=screenFocus+(sceneUv-screenFocus)*(1.-sceneLens);
    float wetLook=clamp(max(max(wet,activity*.6),lensMask*uInnerBlur),0.,1.)*uOpacity;
    float radius=max(uHoverBlur*wetLook,uBaseBlur);
    float wetMix=smoothstep(0.,.35,wetLook)*smoothstep(uBaseBlur,uBaseBlur+1.5,radius);
    if(wetMix<.999) content=lensScene(uScene,sceneUv,uSceneTexel);
    if(wetMix>.001) {
      // 8 blur taps + 2 chroma taps (was 36 reads); fixed pattern, no shimmer.
      vec2 px=1./uSize, lo=uSceneTexel*.5, hi=1.-uSceneTexel*.5;
      vec3 blurred=vec3(0.);
      for(int i=0;i<8;i++) {
        float a=float(i)*2.39996;
        vec2 o=vec2(cos(a),sin(a))*sqrt((float(i)+.5)/8.)*radius*px;
        blurred+=texture2D(uScene,clamp(sceneUv+o,lo,hi)).rgb;
      }
      blurred/=8.;
      vec2 radial=normalize((vUv-uFocus)*uSize+vec2(.0001))*px*uChroma*wetLook;
      blurred.r=mix(blurred.r,texture2D(uScene,clamp(sceneUv+radial,lo,hi)).r,.5);
      blurred.b=mix(blurred.b,texture2D(uScene,clamp(sceneUv-radial,lo,hi)).b,.5);
      content=mix(content,blurred,wetMix);
    }
  }
  vec3 color=heat*heatAlpha+(plateAlpha+content*(1.-plateAlpha))*(1.-heatAlpha);
  // Triangular dither: breaks 8-bit banding in the soft gradients.
  vec2 seed=gl_FragCoord.xy+fract(uTime*7.31)*vec2(97.,57.);
  float n=fract(sin(dot(seed,vec2(12.9898,78.233)))*43758.5453)+fract(sin(dot(seed,vec2(39.346,11.135)))*24634.6345)-1.;
  // Base dither everywhere, plus a visible film grain inside the colour that
  // swells with scroll speed — both break up gradient banding.
  float grain=uDither/255.+(heatAlpha+trail*.5)*(uHeatGrain+uScrollNoise*.14)+uScrollNoise*.02;
  color+=n*grain;
  gl_FragColor=vec4(color,1.);
}
`;

// Final hover pass over the WHOLE composite (scene, white plate, cutout edge
// and colour): everything is smeared along the ray to the cursor, strongest
// around the rim of the bulge and clear right under it — the lens-blur look of
// the reference. Jittered steps so thin details never repeat as ghost lines.
export const hoverSmearFragment = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uComposite;
uniform vec2 uTexel, uFocus, uSize;
uniform float uAmount, uRadius, uDispersion, uFalloff;
void main() {
  vec2 ray=vUv-uFocus;
  float fromR=length(ray*uSize)/max(uRadius,1.);
  // Local but soft: eases in from the cursor and out with a long gaussian
  // tail (no visible ring edge) that fades over several radii.
  float inner=smoothstep(0.,1.2,fromR);
  float outer=exp(-pow(max(fromR-.5,0.)/uFalloff,2.));
  float smear=uAmount*inner*inner*outer;
  vec2 lo=uTexel*.5, hi=1.-uTexel*.5;
  if(smear<.002) { gl_FragColor=vec4(texture2D(uComposite,vUv).rgb,1.); return; }
  float jitter=fract(sin(dot(gl_FragCoord.xy,vec2(39.346,11.135)))*24634.6345);
  vec3 col=vec3(0.);
  float total=0.;
  for(int i=0;i<14;i++) {
    float p=(float(i)+jitter)/14.;
    float w=1.-p*.6;
    float scale=1.-smear*p, spread=uDispersion*smear*p;
    col.r+=texture2D(uComposite,clamp(uFocus+ray*(scale+spread),lo,hi)).r*w;
    col.g+=texture2D(uComposite,clamp(uFocus+ray*scale,lo,hi)).g*w;
    col.b+=texture2D(uComposite,clamp(uFocus+ray*(scale-spread),lo,hi)).b*w;
    total+=w;
  }
  gl_FragColor=vec4(col/total,1.);
}
`;
