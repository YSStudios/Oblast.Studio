import * as T from "three";

const vertexShader = /* glsl */ `
  attribute float radial;
  uniform float time;
  varying vec2 st;
  varying float radius;
  varying vec3 eye, surface;

  void main() {
    // Match the liquid alloy around the aperture, including its normal shear.
    float phase = position.x*1.43 + time*.63 + position.z*.51;
    vec3 p = position;
    p.y += .063*sin(phase);
    vec3 n = normal - vec3(.09, 0., .032)*cos(phase)*normal.y;
    vec4 view = modelViewMatrix*vec4(p, 1.);
    eye = -view.xyz;
    surface = normalMatrix*n;
    st = uv;
    radius = radial;
    gl_Position = projectionMatrix*view;
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D map;
  uniform float time, reveal, opacity, side;
  varying vec2 st;
  varying float radius;
  varying vec3 eye, surface;

  float hash(vec2 cell) {
    vec3 p = fract(cell.xyx * vec3(.1031, .1030, .0973));
    p += dot(p, p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
  }

  float lobe(float x) { return exp(-x*x); }

  void main() {
    vec3 v = normalize(eye);
    vec3 n = normalize(surface);
    vec3 ray = reflect(-v, n);
    float grazing = 1.-abs(dot(n,v));
    vec2 p = (st-.5)*vec2(side, 1.);
    float angle = ray.x*side + .4*ray.y;
    float edge = smoothstep(.71, 1., radius);
    float phase = time*.62 + p.y*6. + angle*1.4;

    // A curved travelling front with a soft afterglow and isolated fragments
    // shedding off its leading edge. Fixed UV cells keep scrubbing reversible.
    float d = .5 + p.x*.65 + p.y*.36 + .048*sin(phase) + .09*p.y*p.y
                  - mix(-.31, 1.36, reveal);
    float aa = max(fwidth(d), .001);
    float pulse = smoothstep(.0,.08,reveal)*(1.-smoothstep(.84,1.,reveal));
    float body = 1.-smoothstep(-.075-aa,.018+aa,d);
    float cloud = pulse*lobe(d/.132);
    float line = pulse*lobe(d/(.009+aa));
    vec2 cells = st*vec2(152.,114.);
    vec2 width = max(fwidth(cells), vec2(.001));
    vec2 q = abs(fract(cells)-.5);
    float id = hash(floor(cells));
    vec2 pixel = 1.-smoothstep(vec2(.19)-width*.5, vec2(.19)+width*.5, q);
    float sparks = pulse*pixel.x*pixel.y*smoothstep(.88,.997,id)
                 * lobe((d-.07*id)/.072)*(.7+.3*cos(id*78.+time*4.));

    // The image is an sRGB texture. Sample and light in linear space, then
    // convert once at output. The three channels coincide after the scan.
    vec2 axis = normalize(vec2(.86*side,.47+.28*cos(phase)));
    vec2 bend = axis*cloud*(.017*sin(31.*d)+.008*angle);
    vec2 split = axis*(cloud*.011+line*.004);
    vec2 sampleUV = st+bend;
    vec3 photo = texture2D(map,sampleUV).rgb;
    if (reveal > 0. && reveal < 1.) {
      photo.r = texture2D(map,sampleUV+split).r;
      photo.b = texture2D(map,sampleUV-split).b;
    }

    vec3 ice = vec3(.22,.72,1.);
    vec3 violet = vec3(.60,.34,1.);
    vec3 blush = vec3(1.,.38,.75);
    vec3 film = mix(ice, violet, .5+.5*sin(phase+23.*d));
    film = mix(film, blush, .5+.5*cos(3.*angle+phase+39.*d));
    float flash = lobe((angle+.24*p.y+.055*sin(time*.4)-.27)/.079);
    float sheen = edge*(.04+.13*grazing+.1*flash) + .006*flash;
    vec3 color = mix(photo,film,sheen);
    color += film*(cloud*.38+line*.37+sparks*.75);
    color += vec3(.88,.97,1.)*(line*(.26+.4*flash)+sparks*.65);
    float alpha = max(body, min(1.,.49*cloud+.48*line+sparks));
    alpha *= opacity*(1.-smoothstep(.987,1.,radius));
    if (alpha < .001) discard;
    gl_FragColor = vec4(color,alpha);
    #include <colorspace_fragment>
  }
`;

export function hologram(map: T.Texture, side: number): T.ShaderMaterial {
  return new T.ShaderMaterial({
    uniforms: {
      map: { value: map },
      side: { value: side < 0 ? -1 : 1 },
      time: { value: 0 },
      reveal: { value: 0 },
      opacity: { value: 1 },
    },
    vertexShader,
    fragmentShader,
    side: T.DoubleSide,
    transparent: true,
    forceSinglePass: true,
    depthWrite: false,
    toneMapped: false,
  });
}
