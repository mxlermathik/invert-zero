import { ShaderMaterial } from 'three'
import type { DayCycle } from './atmosphere/DayCycle'

/** Analytical sky reflection on the glazed garden facades and the metal dock. */
export function glazing(cycle: DayCycle, park: boolean) {
  return new ShaderMaterial({
    uniforms: { ...cycle.uniforms, uPark: { value: park } },
    vertexShader: `
      varying vec3 vPosition,vNormal;
      varying vec2 vUv;
      void main(){
        vPosition = (modelMatrix*vec4(position,1.)).xyz;
        vNormal = normalize(mat3(modelMatrix)*normal);
        vUv = uv;
        gl_Position = projectionMatrix*viewMatrix*vec4(vPosition,1.);
      }
    `,
    fragmentShader: `
      varying vec3 vPosition,vNormal;
      varying vec2 vUv;
      uniform vec3 uSun, uMoon, uPhase, uHaze;
      uniform float uDensity;
      uniform bool uPark;
      void main(){
        vec3 n = normalize(vNormal);
        vec3 ray = normalize(vPosition-cameraPosition);
        vec3 r = reflect(ray,n);
        float y = r.y;
        float distanceToEye = length(vPosition-cameraPosition);
        vec3 horizon = mix(uHaze,vec3(1.,.62,.35),.64*uPhase.y);
        vec3 glass = mix(vec3(.161,.325,.391),uPark ? vec3(.392,.733,.806) : vec3(.106,.412,.666),smoothstep(-.7,.6,y));
        glass = mix(glass,horizon,.68*exp(-abs(y+.09)*6.7));
        glass *= 1.-.24*uPhase.y-.64*uPhase.z;
        glass += vec3(.89,.71,.44)*pow(max(0.,dot(r,uSun)),45.)*(1.-uPhase.z);
        glass += vec3(.32,.54,.88)*pow(max(0.,dot(r,uMoon)),45.)*uPhase.z;
        vec2 grid = fract(vUv*vec2(1.2,.72));
        float seam = max(1.-smoothstep(.012,.036,grid.x),1.-smoothstep(.022,.067,grid.y));
        glass *= 1.-.33*seam;
        if (uPark) {
          float mullion = max(step(grid.x,.083),step(grid.y,.17));
          glass = mix(glass,vec3(.69,.701,.645)*(1.-.61*uPhase.z),mullion*.54);
        }
        glass *= .78+.22*max(0.,dot(n,mix(uSun,uMoon,uPhase.z)));
        float fog = 1.-exp(-pow(distanceToEye*uDensity,2.));
        gl_FragColor = vec4(mix(glass,uHaze,fog),1.);
      }
    `,
  })
}
