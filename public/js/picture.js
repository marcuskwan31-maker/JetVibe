// How big the world's picture is. On graphics 4 to 6 it's as big as the canvas. On 1 to 3 the
// canvas always has the screen's full sharpness, the world is drawn a bit smaller (scale) with
// smooth edges, and the last step makes it bigger again without blocks or jagged lines.
import * as THREE from 'three';

export const picture = { scale: 1 };

const size = new THREE.Vector2();
// the world's picture in pixels (a shared vector: copy it if you keep it)
export function pictureSize(renderer) {
  renderer.getDrawingBufferSize(size);
  if (picture.scale < 1) size.multiplyScalar(picture.scale).round();
  return size;
}

// Making the picture bigger: every pixel looks at the 12 nearest ones, finds out which way the
// edge there runs, and blends along it instead of across it. (The method is the one of AMD's
// FidelityFX Super Resolution 1, which is free to use: MIT licence.)
export const ENLARGE_GLSL = /* glsl */ `
  uniform sampler2D tSmall;
  vec3 jvPx( ivec2 p, ivec2 top ) { return texelFetch( tSmall, clamp( p, ivec2( 0 ), top ), 0 ).rgb; }
  float jvLuma( vec3 c ) { return c.g + 0.5 * ( c.r + c.b ); }
  // one corner's share of the direction: a above, b left, c the corner, d right, e below
  void jvEdge( inout vec2 dir, inout float len, float w, float a, float b, float c, float d, float e ) {
    vec2 s = vec2( d - b, e - a );
    vec2 most = max( max( abs( vec2( d - c, e - c ) ), abs( vec2( c - b, c - a ) ) ), vec2( 1e-5 ) );
    vec2 k = clamp( abs( s ) / most, 0.0, 1.0 );
    dir += s * w;
    len += dot( k, k ) * w;
  }
  void jvTap( inout vec4 acc, vec2 off, vec2 dir, vec2 len2, float lob, float clp, vec3 c ) {
    vec2 v = vec2( dot( off, dir ), dot( off, vec2( - dir.y, dir.x ) ) ) * len2;
    float d2 = min( dot( v, v ), clp );
    float wb = 0.4 * d2 - 1.0, wa = lob * d2 - 1.0;
    float w = ( 1.5625 * wb * wb - 0.5625 ) * wa * wa;
    acc += vec4( c * w, w );
  }
  vec3 jvEnlarge( vec2 uv ) {
    ivec2 sz = textureSize( tSmall, 0 ), top = sz - 1;
    vec2 pp = uv * vec2( sz ) - 0.5, f0 = floor( pp ), t = pp - f0;
    ivec2 o = ivec2( f0 );
    vec3 b = jvPx( o + ivec2( 0, - 1 ), top ), c = jvPx( o + ivec2( 1, - 1 ), top );
    vec3 e = jvPx( o + ivec2( - 1, 0 ), top ), f = jvPx( o, top ), g = jvPx( o + ivec2( 1, 0 ), top ), h = jvPx( o + ivec2( 2, 0 ), top );
    vec3 i = jvPx( o + ivec2( - 1, 1 ), top ), j = jvPx( o + ivec2( 0, 1 ), top ), k = jvPx( o + ivec2( 1, 1 ), top ), l = jvPx( o + ivec2( 2, 1 ), top );
    vec3 m = jvPx( o + ivec2( 0, 2 ), top ), n = jvPx( o + ivec2( 1, 2 ), top );
    float bL = jvLuma( b ), cL = jvLuma( c ), eL = jvLuma( e ), fL = jvLuma( f ), gL = jvLuma( g ), hL = jvLuma( h );
    float iL = jvLuma( i ), jL = jvLuma( j ), kL = jvLuma( k ), lL = jvLuma( l ), mL = jvLuma( m ), nL = jvLuma( n );
    vec2 dir = vec2( 0.0 );
    float len = 0.0;
    jvEdge( dir, len, ( 1.0 - t.x ) * ( 1.0 - t.y ), bL, eL, fL, gL, jL );
    jvEdge( dir, len, t.x * ( 1.0 - t.y ), cL, fL, gL, hL, kL );
    jvEdge( dir, len, ( 1.0 - t.x ) * t.y, fL, iL, jL, kL, mL );
    jvEdge( dir, len, t.x * t.y, gL, jL, kL, lL, nL );
    float d2 = dot( dir, dir );
    dir = d2 < 3e-5 ? vec2( 1.0, 0.0 ) : dir / sqrt( d2 );
    len *= 0.5;
    len *= len;
    float stretch = 1.0 / max( abs( dir.x ), abs( dir.y ) );
    vec2 len2 = vec2( 1.0 + ( stretch - 1.0 ) * len, 1.0 - 0.5 * len );
    float lob = 0.5 - 0.29 * len, clp = 1.0 / lob;
    vec4 acc = vec4( 0.0 );
    jvTap( acc, vec2( 0.0, - 1.0 ) - t, dir, len2, lob, clp, b );
    jvTap( acc, vec2( 1.0, - 1.0 ) - t, dir, len2, lob, clp, c );
    jvTap( acc, vec2( - 1.0, 0.0 ) - t, dir, len2, lob, clp, e );
    jvTap( acc, - t, dir, len2, lob, clp, f );
    jvTap( acc, vec2( 1.0, 0.0 ) - t, dir, len2, lob, clp, g );
    jvTap( acc, vec2( 2.0, 0.0 ) - t, dir, len2, lob, clp, h );
    jvTap( acc, vec2( - 1.0, 1.0 ) - t, dir, len2, lob, clp, i );
    jvTap( acc, vec2( 0.0, 1.0 ) - t, dir, len2, lob, clp, j );
    jvTap( acc, vec2( 1.0, 1.0 ) - t, dir, len2, lob, clp, k );
    jvTap( acc, vec2( 2.0, 1.0 ) - t, dir, len2, lob, clp, l );
    jvTap( acc, vec2( 0.0, 2.0 ) - t, dir, len2, lob, clp, m );
    jvTap( acc, vec2( 1.0, 2.0 ) - t, dir, len2, lob, clp, n );
    // (never brighter or darker than what's around it, so there are no halos)
    return clamp( acc.rgb / acc.w, min( min( f, g ), min( j, k ) ), max( max( f, g ), max( j, k ) ) );
  }`;
