import * as THREE from 'three';
import { PAINTED } from './villager';

// What people are made of. Skin lets light in and glows a little warm, in the
// shade too, where plain shading turns it grey. And paint that hits somebody
// soaks into whatever it meets there, cloth, skin or hair, instead of lying on top.

/** Splashes one body can carry. */
const MOST = 6;

export interface Paint { at: THREE.Vector4[]; color: THREE.Color[]; n: { value: number } }
export const makePaint = (): Paint => ({ at: Array.from({ length: MOST }, () => new THREE.Vector4()), color: Array.from({ length: MOST }, () => new THREE.Color()), n: { value: 0 } });

const NOISE = `
  float fleshHash( vec3 p ) { p = fract( p * 0.3183 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
  float fleshNoise( vec3 x ) {
    vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( mix( fleshHash( i ), fleshHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( fleshHash( i + vec3( 0, 1, 0 ) ), fleshHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
      mix( mix( fleshHash( i + vec3( 0, 0, 1 ) ), fleshHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( fleshHash( i + vec3( 0, 1, 1 ) ), fleshHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
  }`;

/** `rest` takes the mesh's stored positions to the standing body, in metres: where paint is measured. */
export function makeFlesh(mat: THREE.MeshStandardMaterial, paint: Paint, rest: THREE.Matrix4, skin: boolean) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.paintAt = { value: paint.at };
    s.uniforms.paintColor = { value: paint.color };
    s.uniforms.paintN = paint.n;
    s.uniforms.restM = { value: rest };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 restM;\nvarying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = ( restM * vec4( position, 1.0 ) ).xyz;');
    let f = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec4 paintAt[ ${MOST} ];\nuniform vec3 paintColor[ ${MOST} ];\nuniform int paintN;\nvarying vec3 vRest;${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float wetPaint = 0.0;
  if ( paintN > 0 ) {
    float rough = fleshNoise( vRest * 26.0 ) * 0.65 + fleshNoise( vRest * 70.0 ) * 0.35;
    float drops = fleshNoise( vRest * 52.0 + 9.0 );
    float runs = fleshNoise( vec3( vRest.x * 75.0, vRest.y * 3.0, vRest.z * 75.0 ) );
    for ( int i = 0; i < ${MOST}; i ++ ) {
      if ( i >= paintN ) break;
      vec3 o = vRest - paintAt[ i ].xyz;
      float r = paintAt[ i ].w;
      // it runs down from where it hit
      if ( o.y < 0.0 ) o.y *= mix( 1.0, 0.42, smoothstep( 0.5, 0.75, runs ) );
      float d = length( o ) / r + ( rough - 0.5 ) * 1.1;
      float a = max( smoothstep( 1.0, 0.94, d ), smoothstep( 0.72, 0.76, drops - max( d - 1.0, 0.0 ) * 0.16 ) * step( d, 2.3 ) );
      diffuseColor.rgb = mix( diffuseColor.rgb, paintColor[ i ] * ( 0.86 + 0.22 * rough ), a );
      wetPaint = max( wetPaint, a );
    }
  }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, 0.2, wetPaint );');
    if (skin) {
      f = f
        // light goes in on the bright side and comes out red just past the edge of the shadow
        .replace('#include <lights_physical_pars_fragment>', () => THREE.ShaderChunk.lights_physical_pars_fragment.replace(
          'vec3 irradiance = dotNL * directLight.color;',
          'float turned = dot( geometryNormal, directLight.direction );\n\tvec3 irradiance = saturate( ( vec3( turned ) + vec3( 0.3, 0.1, 0.05 ) ) / vec3( 1.3, 1.1, 1.05 ) ) * directLight.color;'));
    }
    // faces have to be read in the shade of an awning: people catch a little more of the sky than
    // things do, and what it lends their skin is warmed by the blood underneath
    f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= ${skin ? 'vec3( 1.68, 1.4, 1.2 )' : '1.25'};`);
    // a painter runs a warm light round the edge of everybody
    if (PAINTED) {
      f = f.replace('#include <opaque_fragment>', `float edge = pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 3.0 );
  outgoingLight += diffuseColor.rgb * edge * vec3( 1.0, 0.82, 0.6 ) * ( 0.25 + 0.75 * saturate( normal.y * 0.5 + 0.5 ) ) * dot( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3( 1.2 ) );
  #include <opaque_fragment>`);
    }
    s.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => (skin ? 'flesh-skin' : 'flesh') + (PAINTED ? '-painted' : '');
}

/** A splash on someone, `side` radians round from the front and `height` metres up. Returns what washes it off. */
export function splash(paint: Paint, side: number, height: number, color: THREE.ColorRepresentation, r = 0.1 + Math.random() * 0.035) {
  const i = paint.n.value < MOST ? paint.n.value++ : Math.floor(Math.random() * MOST);
  const y = Math.min(1.42, Math.max(0.98, height));
  paint.at[i].set(Math.sin(side) * 0.16, y, -Math.cos(side) * 0.12, r);
  paint.color[i].set(color);
}
