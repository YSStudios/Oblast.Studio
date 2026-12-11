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
  vec2 velocity=texture2D(uVelocity,vUv).xy-vec2(r-l,t-b);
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

export const revealFragment = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uDye, uVideo;
uniform vec2 uVideoScale;
uniform float uFade;
void main() {
  vec3 dye = texture2D(uDye, vUv).rgb;
  float density = max(dye.r, max(dye.g, dye.b));
  float reveal = pow(clamp(density * .1, 0., 1.), .1);
  vec3 footage = texture2D(uVideo, (vUv - .5) * uVideoScale + .5).rgb;

  // The Pen puts its premultiplied white-minus-dye plate over the image.
  vec3 plate = max(vec3(1.) - dye, vec3(0.));
  vec3 composite = min(plate + footage * reveal, vec3(1.));

  // Encode that same result as a transparent overlay on our white SVG plate.
  vec3 absorption = vec3(1.) - composite;
  float alpha = max(absorption.r, max(absorption.g, absorption.b));
  vec3 color = vec3(1.) - absorption / max(alpha, .0001);
  gl_FragColor = vec4(color, alpha * uFade);
}
`;
