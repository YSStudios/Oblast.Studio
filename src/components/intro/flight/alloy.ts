import * as THREE from "three";

// A studio reflected in an open sky. Broad black flags let the eye distinguish
// the silver from the white clouds. The blue fill comes from the actual sky.
const vertexShader = /* glsl */ `
  varying vec3 point, localNormal, incident;
  varying vec3 worldX, worldY, worldZ;
  #ifdef RIBBON
    attribute vec4 neighbour;
    attribute vec3 tangentAlong;
    varying vec4 dye;
    varying vec3 spine;
  #endif
  #ifdef CURRENT
    attribute vec3 centerline;
    uniform float gather;
    uniform vec3 restEnd, targetEnd, twinEnd, sweep, lead, twinLead;
  #endif
  #ifdef FINISH
    #ifdef YELLOW
      attribute float _course;
    #else
      attribute vec4 mount;
    #endif
    uniform float settle;
    uniform vec3 head;
    varying float liquid;
  #endif
  uniform float time,front;
  void main() {
    #ifdef RIBBON
      dye=neighbour;
      spine=tangentAlong;
    #endif
    point = position;
    localNormal = normal;
    worldX = normalize(modelMatrix[0].xyz);
    worldY = normalize(modelMatrix[1].xyz);
    worldZ = normalize(modelMatrix[2].xyz);
    vec3 displaced=point;
    #ifdef CURRENT
      // Warp the last bend onto the exact world-space point where this
      // material enters the wordmark, even on narrow portrait screens.
      float along=-centerline.z;
      float bend=smoothstep(48.5,61.,along);
      float tail=smoothstep(0.,4.4,along-mix(39.,61.,gather));
      if(gather==0.) tail=1.;
      // Keep the long bend calm while the last turn threads the apertures.
      float turn=smoothstep(56.6,61.,along);
      vec3 offset=bend*(sweep-restEnd)+turn*(targetEnd-sweep);
      float pulse=sin(2.22*along-3.8*front-time*1.12);
      float swell=1.+(.30-.22*turn)*pulse*smoothstep(48.,57.,along);
      // Keep the moving bend just ahead of the letters it has deposited.
      float arc=smoothstep(51.,58.,along)*(1.-smoothstep(58.,61.,along));
      offset.x+=arc*abs(restEnd.x)*.235;
      offset.y-=arc*.37;
      // Blend into the tangent of the wet stroke. Both strands reach
      // their own leading edge with matching position and direction.
      float run=max(0.,61.-along);
      float join=1.-smoothstep(0.,2.4,run);
      float reach=run*1.9/(1.+.9*run);
      vec3 entry=targetEnd+lead*reach+vec3(0.,0.,.86*run);
      offset=mix(offset,entry-centerline,join);
      displaced=centerline+(point-centerline)*swell*tail+offset;
      float shear=1.-smoothstep(56.,61.,along);
      float phase=displaced.x*1.43+time*.63+displaced.z*.51;
      displaced.y+=.063*sin(phase)*shear;
      localNormal.x-=.09*cos(phase)*normal.y*shear;
      localNormal.z-=.032*cos(phase)*normal.y*shear;
      // Inverse transpose of the bend, including the terminal taper.
      float t=clamp((along-48.5)/12.5,0.,1.);
      float h=clamp((along-56.6)/4.4,0.,1.);
      vec3 slope=6.*t*(1.-t)/12.5*(sweep-restEnd)+6.*h*(1.-h)/4.4*(targetEnd-sweep);
      slope=mix(slope,-1.9*lead/pow(1.+.9*run,2.),join);
      localNormal.z+=dot(slope,localNormal);
      #ifdef RIBBON
        dye.xyz+=mix(turn,1.,join)*(twinEnd-targetEnd)+reach*join*(twinLead-lead);
        dye.w*=tail;
      #endif
    #elif defined(FINISH)
      #ifdef YELLOW
      // Pull the wet leading edge out of the tip along the actual spline.
      float set = smoothstep(0., .014, front-_course);
      float extend = set;
      liquid = 1.-set;
      displaced = mix(head,point,set);
      #else
      // Collapse the unpoured vertices to the contact point. Grow each
      // offshoot from its own mount, with the long points arriving last.
      float age=front-mount.x;
      float set=smoothstep(.0,1.24,age);
      float lengthFromRoot=mount.w;
      float extend=smoothstep(.12+.33*lengthFromRoot,1.48+.56*lengthFromRoot,age);
      vec3 arm=point-mount.xyz;
      float curl=(1.-extend)*(smoothstep(-.23,.23,arm.y)*2.-1.)*.69;
      mat2 twist=mat2(cos(curl),sin(curl),-sin(curl),cos(curl));
      arm.xy=twist*arm.xy;
      arm.z+=.32*sin(3.14159*extend)*min(1.,lengthFromRoot);
      displaced=mix(head,mount.xyz+arm*extend,set);
      liquid=max(1.-set,(1.-extend)*smoothstep(.02,.42,lengthFromRoot));
      localNormal.xy=mix(normal.xy,twist*normal.xy,smoothstep(.02,.4,lengthFromRoot));
      #endif
      float edge=smoothstep(.44,2.,abs(point.y))*set*extend;
      float ripple=.09*sin(1.75*point.x+time*.75+point.y);
      float fold=.36*(1.-settle);
      displaced.y+=edge*(ripple-fold*sign(point.y));
      displaced.z+=edge*(fold+.1*cos(time*.64+point.x*1.19));
      localNormal.x-=edge*.155*cos(1.75*point.x+time*.75+point.y)*normal.y;
    #elif !defined(DROP)
      float phase=point.x*1.43+time*.63+point.z*.51;
      displaced.y+=.063*sin(phase);
      localNormal.x-=.09*cos(phase)*normal.y;
      localNormal.z-=.032*cos(phase)*normal.y;
    #endif
    vec4 world = modelMatrix * vec4(displaced, 1.);
    incident = world.xyz - cameraPosition;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const fragmentShader = /* glsl */ `
  precision highp sampler3D;
  uniform sampler3D volume;
  uniform sampler2D sky;
  uniform float time, opacity, wobble;
  #ifdef FINISH
    uniform float cloudHeight;
  #endif
  uniform vec3 lens;
  varying vec3 point, localNormal, incident;
  varying vec3 worldX, worldY, worldZ;
  #ifdef RIBBON
    varying vec4 dye;
    varying vec3 spine;
  #endif
  #ifdef FINISH
    varying float liquid;
  #endif
  const vec3 acid = vec3(.938,1.,.145);
  float strip(float x, float w, float feather) {
    float aa = min(.095,fwidth(x)*.6);
    return 1.-smoothstep(w-aa,w+feather+aa,abs(x));
  }

  vec3 studio(vec3 r) {
    float h = r.y + .13*r.x + .09*sin(4.*r.z+time*.21);
    vec3 env = texture2D(sky, vec2(.5+.48*r.x,.51+.48*h)).rgb;
    vec3 col = mix(vec3(.18,.23,.34),vec3(.96,.98,1.),smoothstep(.04,.44,abs(h)));
    col *= .61 + env*.39;
    col = mix(col,vec3(.069,.079,.099),strip(h+.07,.071,.038));
    col = mix(col,vec3(.20,.24,.28),strip(h-.46+.14*r.z,.045,.14)*.79);
    col = mix(col,vec3(.055,.063,.084),strip(h+.73-.16*r.z,.077,.135));
    col = mix(col,vec3(.02,.026,.048),strip(r.x+.25*r.z+.56,.055,.084)*smoothstep(-.84,.24,r.z));
    col += vec3(.75,.82,.9)*strip(h-.17,.062,.044);
    col += vec3(1.)*strip(h+.24,.035,.03);
    col += vec3(.95)*strip(r.z-.12+.2*r.x,.052,.025)*smoothstep(-.5,.7,r.y);
    col += vec3(.8)*strip(r.x+.15*r.y-.57,.034,.045)*smoothstep(-.35,.08,r.z);
    return col;
  }

  #ifdef REFLECT
  // Trace a secondary reflection against both signed distance channels of
  // the baked sculpture in local space. Skip the originating surface.
  vec3 bounce(vec3 origin, vec3 ray, vec3 background) {
    float travel = .035;
    float glow = 0.;
    vec3 tint = background;
    for(int i=0; i<14; ++i) {
      vec3 p = origin + travel*ray;
      vec3 uv = p/vec3(14.,8.,4.)+.5+vec3(.5/112.,.5/64.,.5/32.);
      if(any(lessThan(uv,vec3(0.))) || any(greaterThan(uv,vec3(1.)))) break;
      vec2 d = texture(volume,uv).rg*2.55-.5;
      float nearD = min(d.r,d.g);
      float footprint=.033+.026*travel;
      float strength=(1.-smoothstep(.006,footprint,nearD))*(1.-smoothstep(1.4,4.5,travel)*.92);
      if (strength>glow) {
        glow=strength;
        tint=mix(vec3(.18,.22,.3),acid,1.-smoothstep(-.03,.03,d.g-d.r));
      }
      if (nearD<=.006 || travel>4.5) break;
      travel+=max(.042,.95*nearD);
    }
    return mix(background,tint,glow*.94);
  }
  #endif

  void main() {
    mat3 axes = mat3(worldX,worldY,worldZ);
    vec3 n = normalize(localNormal);
    vec3 eye = normalize(incident) * axes;
    vec3 shift = point*vec3(3.7,4.9,2.9);
    n = normalize(n + wobble*(sin(shift.yzx+time*.51)+.5*cos(shift.zxy-time*.34)));
    vec2 delta = gl_FragCoord.xy-lens.xy;
    float g = exp(-dot(delta,delta)*.000049);
    n = normalize(n + vec3(delta*.003,0.)*lens.z*g);
    vec3 ray = reflect(eye,n);
    vec3 r = axes*ray;
    float rim = pow(1.-clamp(dot(-eye,n),0.,1.),3.);
    vec3 col = studio(r);
    float specular=col.g;
    #ifdef REFLECT
      #ifdef FINISH
        col=mix(bounce(point+n*.059,ray,col),col,liquid);
        col=mix(col,acid*(.85+.15*col),liquid*.72*strip(r.y-.15,.19,.14));
      #else
        col = bounce(point+n*.059,ray,col);
      #endif
    #endif
    #if defined(FINISH) && defined(REFLECT)
      // A dark overhead flag gives the long, thin letter strokes enough
      // weight against the bright horizon without dulling the ornament.
      float ink=1.-smoothstep(.42,.72,abs(point.y));
      col*=1.-ink*(.16+.47*strip(r.y+.07*r.x,.26,.19));
      col+=ink*.42*strip(r.y-.26,.021,.04);
    #endif
    #ifdef RIBBON
      // Distance of this reflected ray from the adjacent yellow stroke,
      // approximated by its local tangent cylinder.
      vec3 across = cross(ray,normalize(spine));
      vec3 gap = dye.xyz - point;
      float hit = abs(dot(gap,normalize(across)));
      float facing = dot(cross(gap,normalize(spine)),across);
      float band = 1.-smoothstep(.38*dye.w,1.4*dye.w+.04,hit);
      col = mix(col,acid*(.83+.17*col),band*smoothstep(.0,.025,facing));
    #endif
    #ifdef DROP
      col=mix(col,acid,.8*strip(r.y-.07,.19,.13));
    #endif
    #ifdef YELLOW
      float lit = dot(axes*n,normalize(vec3(-.56,.8,.35)));
      vec3 base = mix(vec3(.56,.586,.042),vec3(.984,1.,.31),smoothstep(-1.,.64,lit));
      col = base*(.81+.19*col)+vec3(.025,.037,0.);
      col += smoothstep(1.14,1.5,specular)*vec3(.12,.12,.53);
    #endif
    col = mix(col,vec3(.92,.97,1.),rim*.7);
    float alpha=opacity;
    #ifdef FINISH
      // The cloud bank stays dense below its leading edge, including
      // through the widening gaps between the staggered project rows.
      float height = (incident.y - .065*incident.x) / -incident.z;
      alpha *= smoothstep(cloudHeight-.16,cloudHeight+.16,height);
    #endif
    #ifdef CURRENT
      float distanceToEye=length(incident);
      alpha*=smoothstep(.65,1.9,distanceToEye)*(1.-smoothstep(13.8,22.8,distanceToEye));
      if (alpha < .001) discard;
    #endif
    gl_FragColor=vec4(col,alpha);
  }
`;

// Shader values are authored in display space. The renderer writes straight
// to the canvas, with no HDR compositor or second tone-mapping pass.
export function alloy(
  sky: THREE.Texture,
  volume: THREE.Data3DTexture,
  finish: "alloy" | "citron" | "crest" | "inlay" | "strand" | "thread" | "pool" | "bead",
  lens: THREE.Vector3,
) {
  const final = finish === "crest" || finish === "inlay";
  const yellow = finish === "citron" || finish === "thread" || finish === "inlay" || finish === "bead";
  return new THREE.ShaderMaterial({
    uniforms: {
      sky: { value: sky },
      volume: { value: volume },
      lens: { value: lens },
      settle: { value: 0 },
      head: { value: new THREE.Vector3() },
      restEnd: { value: new THREE.Vector3() },
      sweep: { value: new THREE.Vector3() },
      lead: { value: new THREE.Vector3() },
      twinLead: { value: new THREE.Vector3() },
      targetEnd: { value: new THREE.Vector3() },
      twinEnd: { value: new THREE.Vector3() },
      front: { value: -5.23 },
      gather: { value: 0 },
      time: { value: 0 },
      opacity: { value: 1 },
      ...(final && { cloudHeight: { value: -1 } }),
      wobble: { value: final ? 0.012 : 0.024 },
    },
    defines: {
      ...((finish === "strand" || finish === "thread") && { CURRENT: 1 }),
      ...(finish === "strand" && { RIBBON: 1 }),
      ...(final && { FINISH: 1 }),
      ...((finish === "pool" || finish === "bead") && { DROP: 1 }),
      ...((finish === "alloy" || finish === "crest") && { REFLECT: 1 }),
      ...(yellow && { YELLOW: 1 }),
    },
    vertexShader,
    fragmentShader,
    transparent: true,
  });
}
