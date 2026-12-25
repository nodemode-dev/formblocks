import * as THREE from 'three';

const WIDE_FROM = 6;
const TAPS = 24;

const WIDE_2D = `float fbWideShadow( sampler2DShadow shadowMap, vec2 mapSize, float radius, vec4 at ) {
  float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
  float sum = 0.0;
  for ( int i = 0; i < ${TAPS}; i ++ ) sum += texture( shadowMap, vec3( at.xy + vogelDiskSample( i, ${TAPS}, phi ) * radius / mapSize.x, at.z ) );
  return sum / ${TAPS}.0;
}
`;

const WIDE_CUBE = `float fbWideCube( samplerCubeShadow shadowMap, float spread, vec3 way, vec3 tangent, vec3 bitangent, float depth ) {
  float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
  float sum = 0.0;
  for ( int i = 0; i < ${TAPS}; i ++ ) {
    vec2 tap = vogelDiskSample( i, ${TAPS}, phi ) * spread;
    sum += texture( shadowMap, vec4( way + tangent * tap.x + bitangent * tap.y, depth ) );
  }
  return sum / ${TAPS}.0;
}
`;

const PLACES: Array<[string, (found: string) => string]> = [
  ['float getShadow( sampler2DShadow shadowMap,', (f) => WIDE_2D + f],
  ['if ( frustumTest ) {', (f) => `if ( frustumTest && shadowRadius > ${WIDE_FROM}.0 ) {
  shadow = fbWideShadow( shadowMap, shadowMapSize, shadowRadius, shadowCoord );
} else ${f}`],
  ['float getPointShadow( samplerCubeShadow shadowMap,', (f) => WIDE_CUBE + f],
  ['vec2 sample0 =', (f) => `if ( shadowRadius > ${WIDE_FROM}.0 ) return mix( 1.0, fbWideCube( shadowMap, texelSize, bd3D, tangent, bitangent, dp ), shadowIntensity );
${f}`],
];

let done = false;

/** Shadows wider than a few texels take more samples; narrow ones keep the library's own code, and all of them do if that code is not what is known here. */
export function softShadows(): void {
  if (done) return;
  done = true;
  const chunks = THREE.ShaderChunk as Record<string, string>;
  let text = chunks['shadowmap_pars_fragment'] ?? '';
  if (!PLACES.every(([find]) => text.includes(find))) return;
  for (const [find, next] of PLACES) text = text.replace(find, () => next(find));
  chunks['shadowmap_pars_fragment'] = text;
}
