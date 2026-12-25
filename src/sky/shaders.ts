import * as THREE from 'three';

// Three changes to how three.js lights every material in the game. They must be
// in place before the first material is compiled, so `Lighting` imports this.

let done = false;

export function patchLightShaders() {
  if (done) return;
  done = true;
  const chunk = THREE.ShaderChunk as Record<string, string>;
  const swap = (name: string, from: string | RegExp, to: string) => {
    const next = chunk[name].replace(from, () => to);
    if (next === chunk[name]) console.warn(`light shaders: ${name} has changed in three.js`);
    chunk[name] = next;
  };

  // 1. Lamps that are off, or do not reach this pixel, cost next to nothing.
  swap('lights_fragment_begin',
    /getPointLightInfo\( pointLight, geometryPosition, directLight \);/,
    'directLight.visible = false; if ( pointLight.color.r > 0.0 ) getPointLightInfo( pointLight, geometryPosition, directLight );');
  swap('lights_fragment_begin',
    'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );',
    'if ( directLight.visible ) RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );');

  // 2. The sun has two shadow boxes: a sharp one round the player, drawn every
  // frame, and a wide one for the rest of the view, drawn now and then. The
  // second directional light only carries the wide box and gives no light.
  const loop = /#pragma unroll_loop_start\s+for \( int i = 0; i < NUM_DIR_LIGHTS; i \+\+ \) \{[\s\S]+?\}\s+#pragma unroll_loop_end/;
  const original = chunk.lights_fragment_begin.match(loop)?.[0] ?? '';
  swap('lights_fragment_begin', loop, `
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 2
    directionalLight = directionalLights[ 0 ];
    getDirectionalLightInfo( directionalLight, directLight );
    if ( receiveShadow && dot( geometryNormal, directLight.direction ) > 0.0 ) {
      vec2 fromMiddle = abs( vDirectionalShadowCoord[ 0 ].xy - 0.5 ) * 2.0;
      float wide = smoothstep( 0.84, 0.97, max( fromMiddle.x, fromMiddle.y ) );
      float lit = 1.0;
      if ( wide < 1.0 ) {
        directionalLightShadow = directionalLightShadows[ 0 ];
        lit = getShadow( directionalShadowMap[ 0 ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ 0 ] );
      }
      if ( wide > 0.0 ) {
        directionalLightShadow = directionalLightShadows[ 1 ];
        lit = mix( lit, getShadow( directionalShadowMap[ 1 ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ 1 ] ), wide );
      }
      directLight.color *= lit;
    }
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  #else
  ${original}
  #endif`);

  // 3. Haze is mixed in before tone mapping, like the sky it fades into, and
  // glows where you look toward a low sun.
  chunk.fog_fragment = '';
  chunk.tonemapping_fragment = `
  #ifdef USE_FOG
  {
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
    #else
      float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    #endif
    vec3 hazeColor = pow( fogColor, vec3( 2.2 ) );
    #if defined( STANDARD ) && NUM_DIR_LIGHTS > 0
      float toSun = max( dot( normalize( - vViewPosition ), directionalLights[ 0 ].direction ), 0.0 );
      hazeColor += directionalLights[ 0 ].color * ( pow( toSun, 5.0 ) * 0.06 + pow( toSun, 24.0 ) * 0.07 );
    #endif
    gl_FragColor.rgb = mix( gl_FragColor.rgb, hazeColor, fogFactor );
  }
  #endif
  ` + chunk.tonemapping_fragment;
}
