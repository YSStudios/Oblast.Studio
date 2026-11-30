// Coverage only: the existing scene is rendered once, untouched, behind this
// white plate. No media UVs, render target, second decoder or colour conversion.
export const liquidVertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

export const liquidFragment = /* glsl */ `
uniform vec2 uSize;
uniform vec3 uBackground;
uniform float uTime, uProgress, uEnergy, uBand, uAmplitude, uRadius;
uniform float uMode, uShape, uNoiseScale, uZoom, uOpacity, uDebug, uSplit;
uniform float uImpulse, uDecay;
uniform sampler2D uLogo;
uniform vec4 uSplats[8]; // CSS position, birth time, signed strength
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float noise2(vec2 p) {
  vec2 i=floor(p), f=fract(p), w=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),w.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),w.x),w.y);
}
float fbm(vec2 p) { return .57*noise2(p)+.28*noise2(p*2.03)+.15*noise2(p*4.07); }
float box(vec2 p, vec2 b, float r) {
  vec2 q=abs(p)-b+r;
  return length(max(q,0.0))+min(max(q.x,q.y),0.0)-r;
}
void main() {
  // Match the DOM veil's 54% 50% transform origin exactly.
  vec2 p=(vUv-vec2(.54,.5))*uSize/uZoom+vec2(.04*uSize.x,0.0);
  vec2 halfSize=uSize*vec2(.4,.19)*mix(.08,1.0,uProgress);
  if(uMode>4.5) halfSize=uSize*vec2(.4,.19);
  float r=uShape<.5 ? min(uRadius,min(halfSize.x,halfSize.y)) : 0.0;
  float d=box(p,halfSize,r)*uZoom;
  if(uShape>1.5) {
    float logoWidth=min(uSize.x*.8,uSize.y*1.25)*mix(.65,1.0,uProgress);
    vec2 logoSize=vec2(logoWidth,logoWidth*246.0/520.0);
    vec2 uv=p/logoSize+.5;
    // 1040x492 texture, signed spread +/-32 source pixels, negative inside.
    d=(texture2D(uLogo,uv).r*2.0-1.0)*32.0*logoWidth/1040.0*uZoom;
    if(any(lessThan(uv,vec2(0))) || any(greaterThan(uv,vec2(1)))) d=1000.0;
  }
  if(uMode>4.5) d=max(d,(p.x-mix(-uSize.x*.4-uBand,uSize.x*.4+uBand,uProgress))*uZoom);
  float band=max(2.0,uBand);
  // Logo strokes/counters need a much narrower protected edge band.
  if(uShape>1.5) band=min(band,min(uSize.x*.8,uSize.y*1.25)*.008*uZoom);
  band=max(band,2.0);
  float field=d;
  if(uEnergy>0.0001 && abs(d)<band) {
    vec2 q=p/max(8.0,uNoiseScale);
    vec2 warp=vec2(noise2(q*.8+vec2(uTime*.7,0)),noise2(q*.8+vec2(0,-uTime*.6)))-.5;
    float n=2.0*fbm(q+warp*1.8+vec2(uTime*.32,-uTime*.25))-1.0;
    if(uMode>.5 && uMode<1.5) n=2.0*fbm(q+warp*2.5+vec2(uTime*.5,0))-1.0;
    if(uMode>1.5 && uMode<2.5) {
      float a=atan(p.y+.0001,p.x+.0001);
      n=.65*sin(a*6.0-uTime*8.0)+.35*sin(a*11.0+uTime*5.0);
    }
    if(uMode>2.5 && uMode<3.5) {
      n*=.25;
      for(int i=0;i<8;i++) {
        float age=max(0.0,uTime-uSplats[i].z);
        float dist=length((vUv-.5)*uSize-uSplats[i].xy);
        n+=uSplats[i].w*exp(-age/max(.05,uDecay))*exp(-dist*dist/6000.0)*sin(dist*.09-age*18.0)*uImpulse/20.0;
      }
    }
    float amp=min(uAmplitude,max(0.0,band-2.0))*uEnergy;
    field=d+amp*(1.0-smoothstep(0.0,band,abs(d)))*clamp(n,-1.0,1.0);
  }
  float aa=max(.75,fwidth(field));
  float alpha=1.0-smoothstep(-aa,aa,field);
  if(d<=-band) alpha=1.0;
  if(d>=band) alpha=0.0;
  if(uSplit>.5 && vUv.x<.5) discard;
  if(uDebug>.5) {
    vec3 c=uDebug<1.5 ? vec3(alpha) : (d<0.0 ? vec3(.1,.45,.85) : vec3(.85,.22,.1));
    if(uDebug>1.5) c*=.35+.65*clamp(abs(d)/band,0.0,1.0);
    gl_FragColor=vec4(c,1.0);
  } else gl_FragColor=vec4(uBackground,(1.0-alpha)*uOpacity);
  #include <colorspace_fragment>
}
`;
