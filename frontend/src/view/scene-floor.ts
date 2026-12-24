import * as THREE from 'three';
import { NEUTRAL_GLSL } from './env-light';

export const FLOOR_ALBEDO = 0.4;
export const FLOOR_SUN = 0.4;
export const FLOOR_NEAR = 1.8;
export const FLOOR_FAR = 5.5;

const vertex = `
#include <common>
#include <shadowmap_pars_vertex>
varying vec3 vViewPosition;
varying vec2 vFlat;
varying vec3 vUp;
void main() {
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  vViewPosition = -mvPosition.xyz;
  vUp = transformedNormal;
  vFlat = position.xz;
}
`;

const fragment = `
uniform float uAmbient;
uniform ivec2 uStudio;
uniform vec3 uBack;
uniform float uClear;
uniform float uAlbedo;
uniform float uNear;
varying vec3 vViewPosition;
varying vec2 vFlat;
varying vec3 vUp;
#include <common>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
${NEUTRAL_GLSL}
void main() {
  vec3 p = -vViewPosition;
  vec3 n = normalize(vUp);
  vec3 lit = vec3(0.0);
  vec3 all = vec3(0.0);
  vec3 glow = vec3(0.0);
  vec3 e;
  IncidentLight directLight;
  #if NUM_POINT_LIGHTS > 0
    PointLight pointLight;
    #if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
    PointLightShadow pointLightShadow;
    #endif
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
      pointLight = pointLights[ i ];
      getPointLightInfo( pointLight, p, directLight );
      e = directLight.color * max( dot( n, directLight.direction ), 0.0 );
      all += e;
      #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS )
      pointLightShadow = pointLightShadows[ i ];
      e *= getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar );
      #endif
      lit += e;
    }
    #pragma unroll_loop_end
  #endif
  #if NUM_SPOT_LIGHTS > 0
    SpotLight spotLight;
    #if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
    SpotLightShadow spotLightShadow;
    #endif
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
      spotLight = spotLights[ i ];
      getSpotLightInfo( spotLight, p, directLight );
      e = directLight.color * max( dot( n, directLight.direction ), 0.0 );
      all += e;
      #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
      spotLightShadow = spotLightShadows[ i ];
      e *= getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] );
      #endif
      lit += e;
    }
    #pragma unroll_loop_end
  #endif
  glow = lit;
  #if NUM_DIR_LIGHTS > 0
    DirectionalLight directionalLight;
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    DirectionalLightShadow directionalLightShadow;
    #endif
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
      directionalLight = directionalLights[ i ];
      getDirectionalLightInfo( directionalLight, directLight );
      e = directLight.color * max( dot( n, directLight.direction ), 0.0 );
      all += e;
      #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
      directionalLightShadow = directionalLightShadows[ i ];
      e *= getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] );
      #endif
      lit += e;
      if ( UNROLLED_LOOP_INDEX != uStudio.x && UNROLLED_LOOP_INDEX != uStudio.y ) glow += e * ${FLOOR_SUN.toFixed(2)};
    }
    #pragma unroll_loop_end
  #endif
  float fade = 1.0 - smoothstep( uNear, 1.0, length( vFlat ) );
  vec3 third = vec3( 0.33333 );
  float kept = mix( 1.0, ( uAmbient + dot( lit, third ) ) / max( uAmbient + dot( all, third ), 1e-5 ), fade );
  vec3 pool = fbNeutral( glow * uAlbedo * RECIPROCAL_PI ) * fade;
  float hide = 1.0 - kept;
  vec3 rgb = pool;
  if ( linearToOutputTexel( vec4( 0.5 ) ).r > 0.6 ) {
    vec3 back = fbToSrgb( uBack );
    vec3 want = fbToSrgb( pool + uBack * kept );
    hide = 1.0 - pow( kept, 0.4545 );
    rgb = max( want - back * ( 1.0 - hide ), vec3( 0.0 ) );
  }
  float cover = mix( hide, max( hide, max( rgb.r, max( rgb.g, rgb.b ) ) ), uClear );
  if ( cover < 0.002 && max( rgb.r, max( rgb.g, rgb.b ) ) < 0.002 ) discard;
  gl_FragColor = vec4( rgb, cover );
}
`;

/** How much light a floor gives back: a bright background is already lit, so there only the shadows show. */
export function floorAlbedo(back: THREE.Color): number {
  return FLOOR_ALBEDO * Math.max(0, 1 - (back.r * 0.3 + back.g * 0.6 + back.b * 0.1) * 6);
}

export interface FloorLook {
  sphere: THREE.Sphere;
  y: number;
  ambient: number;
  studio: [number, number];
  back: THREE.Color;
  albedo: number;
  clear: boolean;
  depth: boolean;
}

/** An unseen floor under the model: it darkens the background where a light is hidden and brightens it where one falls. */
export class SceneFloor {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  constructor() {
    const own = {
      uAmbient: { value: 1 }, uStudio: { value: new THREE.Vector2(-1, -1) }, uBack: { value: new THREE.Color(0, 0, 0) }, uClear: { value: 0 }, uAlbedo: { value: FLOOR_ALBEDO }, uNear: { value: FLOOR_NEAR / FLOOR_FAR },
    };
    const material = new THREE.ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment, lights: true, transparent: true, depthWrite: false,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...own },
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), material);
    this.mesh.name = 'scene-floor';
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
    this.mesh.visible = false;
  }

  place(look: FloorLook): void {
    const { mesh } = this;
    const reach = look.sphere.radius * FLOOR_FAR;
    mesh.position.set(look.sphere.center.x, look.y - 0.1, look.sphere.center.z);
    mesh.scale.set(reach, 1, reach);
    mesh.updateMatrixWorld(true);
    const u = mesh.material.uniforms;
    u['uAmbient']!.value = look.ambient;
    (u['uStudio']!.value as THREE.Vector2).set(...look.studio);
    u['uAlbedo']!.value = look.albedo;
    (u['uBack']!.value as THREE.Color).copy(look.back);
    u['uClear']!.value = look.clear ? 1 : 0;
    mesh.material.depthWrite = look.depth;
    mesh.visible = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
