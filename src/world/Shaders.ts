import { AdditiveBlending, DoubleSide, ShaderMaterial } from 'three'
import type { DayCycle } from './atmosphere/DayCycle'

/** Lit windows and distance haze on the distant skyline, without individual window meshes. */
export function cityShader(cycle: DayCycle) {
  return new ShaderMaterial({
    vertexColors: true, uniforms: cycle.uniforms,
    vertexShader: `
      varying vec3 vPosition, vColor, vNormal;
      varying vec2 vUv;
      void main() {
        vColor = color;
        vPosition = position;
        vNormal = normal;
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec3 vPosition, vColor, vNormal;
      varying vec2 vUv;
      uniform vec3 uSun, uMoon, uHaze, uPhase;
      uniform float uDensity;
      float hash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * .1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
      void main() {
        vec3 eye = vPosition-cameraPosition;
        vec3 ray = normalize(eye);
        float dist = length(eye);
        float light = mix(max(0.,dot(vNormal,uSun)),max(0.,dot(vNormal,uMoon)),uPhase.z);
        float sun = pow(max(0.,dot(ray,uSun)),5.) * (1.-uPhase.z);
        float depth = 1.-exp(-pow(dist*uDensity,1.66));
        float low = smoothstep(.0,.63,-ray.y);
        vec3 haze = mix(uHaze,vec3(1.,.51,.27),sun*uPhase.y*.87);
        haze *= 1.-low*.31;
        vec3 ink = pow(vColor,vec3(.4545))*(.65 + light*.77 + .61*uPhase.x - .27*uPhase.z);
        ink += vec3(.175,.07,.07)*light*sun;
        vec2 grid = vUv*vec2(2.6,.84);
        vec2 cell = floor(grid);
        vec2 part = fract(grid);
        float mask = step(.29,part.x)*step(.72,part.y)*step(.5,1.-abs(vNormal.y));
        float rand = hash(cell + floor(vPosition.y*.03));
        float strips = step(.66,hash(floor(cell/vec2(7.,4.)))) * step(.41,rand);
        ink += mix(vec3(.12,.77,1.),vec3(1.,.52,.38),step(.59,hash(floor(cell*.025)))) * strips*mask*(.19+.44*(1.-uPhase.x));
        ink *= 1.-step(.94,fract(vUv.x*.28))*.4;
        ink += vec3(.08,.15,.28)*step(.988,fract(vUv.x*.28))*step(.35,fract(vUv.y*.023));
        ink += vec3(.08,.16,.28)*step(.976,fract(vUv.y*.102))*step(.3,hash(floor(vUv*.35)));
        vec3 color = mix(ink,haze,min(.96,depth*.81+low*.2));
        color = mix(color,uHaze*.46,smoothstep(.38,1.,-ray.y)*.86);
        gl_FragColor = vec4(color,1.);
      }
    `,
  })
}

export function finishShader() {
  return new ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        vec2 p = (vUv-.5)*2.;
        float r = length(p);
        float theta = atan(p.y,p.x);
        float ring = abs(fract(3.1*r-uTime*.73)-.5);
        float pulse = exp(-ring*18.);
        float ticks = smoothstep(.84,.9,r)*(1.-smoothstep(.9,.96,r))*step(.69,fract(theta*21.));
        float grid = step(.942, max(fract(p.x*7.),fract(p.y*7.)));
        vec3 col = vec3(.114,.077,.086)+vec3(1.,.59,.138)*(.21*grid+.72*pulse+ticks+exp(-r*3.));
        col += vec3(1.,.96,.68)*exp(-abs(r-.78)*128.);
        gl_FragColor = vec4(col,1.);
      }
    `,
  })
}

export function columnShader() {
  return new ShaderMaterial({
    transparent: true, side: DoubleSide, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        float streak = pow(max(0.,sin(vUv.x*157.0796)),36.);
        float wave = exp(-fract(vUv.y*1.6-uTime*.52)*16.);
        float alpha = (1.-vUv.y)*(.105 + streak*.27 + wave*.22);
        gl_FragColor = vec4(1.,.675,.25,alpha);
      }
    `,
  })
}
