import { BackSide, Mesh, ShaderMaterial, SphereGeometry, type Texture } from 'three'
import type { SceneId } from '../Scenes'
import type { DayCycle } from './DayCycle'

// All three worlds use one pass on the existing camera-centred sky sphere.
// Only the dock has a planet below the horizon, only Neon has a banded sun.
export function createSky(noise: Texture, cycle: DayCycle, id: SceneId) {
  const material = new ShaderMaterial({
    side: BackSide, depthTest: false, depthWrite: false,
    defines: { NEON: Number(id === 'neon'), DOCK: Number(id === 'solar') },
    uniforms: { ...cycle.uniforms, uNoise: { value: noise } },
    vertexShader: `
      varying vec3 vRay;
      void main() {
        vRay = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec3 vRay;
      uniform vec3 uSun, uMoon, uPhase, uHaze;
      uniform float uTime;
      uniform sampler2D uNoise;

      float hash(vec2 p) {
        vec3 a = fract(vec3(p.xyx)*.1031);
        a += dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      float weather(vec2 p) {
        return texture2D(uNoise,p).r*.58 + texture2D(uNoise,p*2.17).r*.28 + texture2D(uNoise,p*5.41).r*.14;
      }
      float disc(float d, float radius) {
        float aa = max(fwidth(d),.0001);
        return 1.-smoothstep(radius-aa,radius+aa,d);
      }

      // Stereographic coordinates avoid a longitude seam and pinched polar stars.
      vec3 stars(vec3 d) {
        vec2 field = d.xz * (185. / (1. + max(0., d.y)));
        float seed = hash(floor(field));
        vec2 offset = fract(vec2(73.,211.)*seed)*.52+.24;
        float r = length(fract(field)-offset);
        float star = step(.946,seed) * (1.-smoothstep(.01,.24,r));
        float shimmer = .78 + .22*sin(uTime*(.8+fract(seed*271.)*1.6)+seed*4163.);
        return mix(vec3(.64,.81,1.),vec3(1.,.94,.77),fract(seed*153.)) * star * shimmer;
      }

      vec3 moon(vec3 d, float radius) {
        vec3 right = normalize(vec3(-uMoon.z,0.,uMoon.x));
        vec2 uv = vec2(dot(d,right), dot(d,cross(right,uMoon))) / radius;
        vec3 n = vec3(uv,sqrt(max(0.,1.-dot(uv,uv))));
        float lit = smoothstep(-.06,.12,dot(n,vec3(-.57,.28,.77)));
        float maria = smoothstep(.47,.67,weather(uv*.32+vec2(.17,.61)));
        vec3 face = mix(vec3(.97,.98,1.),vec3(.58,.73,.89),maria*.74);
        return mix(vec3(.15,.23,.39),face*(.82+.18*n.z),lit);
      }

      void main() {
        vec3 d = normalize(vRay);
        float h = d.y;
        float day = uPhase.x, dusk = uPhase.y, night = uPhase.z;
        float hot = pow(max(0., .5+.5*dot(d.xz,uSun.xz)),4.);
        float sun = length(d-uSun), lunar = length(d-uMoon);
        vec3 horizon = mix(uHaze, vec3(1.,.88,.64), day*.33*hot);
        horizon = mix(horizon, mix(vec3(.96,.41,.29),vec3(1.,.56,.18),hot), dusk);
        vec3 middle = vec3(.26,.64,.92)*day + vec3(.42,.22,.52)*dusk + vec3(.035,.077,.19)*night;
        vec3 zenith = vec3(.07,.34,.72)*day + vec3(.084,.088,.25)*dusk + vec3(.004,.012,.05)*night;
        vec3 color = mix(horizon,middle,smoothstep(-.045,.36,h));
        color = mix(color,zenith,smoothstep(.22,.91,h));
        color = mix(color,uHaze*vec3(.47,.56,.73),smoothstep(.0,.55,-h));
        if (night > 0. && h > .01) color += stars(d) * night * smoothstep(.01,.23,h);

        #if DOCK
          float limb = h+.153+.07*d.x;
          if (limb < 0.) {
            vec2 p = d.xz / (sqrt(-limb)+.17)*.22 + vec2(.01,uTime*.00023);
            float land = smoothstep(.526,.556,weather(p*.72));
            vec3 sea = mix(vec3(.056,.25,.486), vec3(.26,.64,.749),land*.59);
            float cloud = weather(p*vec2(2.4,4.2)+texture2D(uNoise,p).rg*.38);
            sea = mix(sea, vec3(.862,.951,1.),smoothstep(.39,.73,cloud)*.72);
            sea += vec3(.54,.44,.28)*pow(max(0.,dot(d,reflect(uSun,vec3(0.,1.,0.)))),27.);
            color = mix(sea*(1.-.84*night-.32*dusk),uHaze,exp(limb*4.2));
          }
          color += (.11+.29*day)*vec3(.6,.81,1.)*exp(-abs(limb)*45.);
        #else
          vec2 uv = d.xz/(max(.0,h)+.15)*vec2(.136,.214) + vec2(.0016,.00039)*uTime;
          float n = weather(uv);
          float edge = texture2D(uNoise,uv+uSun.xz*.011).r;
          float cloud = smoothstep(.488,.675,n)*smoothstep(.002,.158,h);
          vec3 pearl = mix(vec3(.59,.78,.92),vec3(1.,.993,.94),clamp(.65+(n-edge)*2.,0.,1.));
          vec3 ember = mix(vec3(.42,.22,.51),vec3(1.,.63,.37),clamp(hot+(n-edge)*2.,0.,1.));
          color = mix(color,pearl*day+ember*dusk+vec3(.09,.15,.28)*night,cloud*(.83-.58*night));
        #endif

        float radius = .066+.021*dusk;
        #if NEON
          radius += .047;
        #endif
        float light = 1.-smoothstep(.0,.73,night);
        float v = (h-uSun.y)/radius;
        vec3 core = mix(vec3(1.,.99,.82),vec3(1.,.39,.17),dusk*(1.-smoothstep(-1.,.61,v)));
        float disk = disc(sun,radius);
        #if NEON
          float bars = smoothstep(.015,.115,abs(fract(v*10.)-.5));
          disk *= mix(1.,bars,smoothstep(.52,.9,-v)*dusk*.86);
          float line = abs(sun-radius*1.2);
          color += vec3(.51,.32,.13)*(1.-smoothstep(0.,.0009+fwidth(line),line))*light;
        #endif
        color += light * (vec3(.46,.22,.08)*exp(-sun*4.6) + vec3(.32,.23,.12)*exp(-abs(sun-radius)*19.));
        color = mix(color,core,disk*light);

        float moonlight = smoothstep(.16,.88,night);
        color += vec3(.18,.32,.56) * moonlight * exp(-lunar*9.);
        float mask = disc(lunar,.084);
        if (mask > 0. && moonlight > 0.) color = mix(color,moon(d,.084),moonlight*mask);
        gl_FragColor = vec4(color + (hash(gl_FragCoord.xy)-.5)*.009,1.);
      }
    `,
  })
  const sky = new Mesh(new SphereGeometry(500, 48, 24), material)
  sky.frustumCulled = false
  sky.renderOrder = -1000
  sky.raycast = () => {}
  return sky
}
