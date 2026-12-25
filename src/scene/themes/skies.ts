import type { ThemeName } from '@/stores/settings'

/* The sky of each theme as shader code: the colour seen in direction `d`, with the light at `sun`.
   Shared by the clouds, the backdrop and the reflections in the glass. */
export const SKIES: Record<ThemeName, string> = {
  dusk: /* glsl */ `
  vec3 skyOf(vec3 d, vec3 sun) {
    float up = max(d.y, 0.0);
    float toSun = max(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), normalize(vec3(sun.x, 0.0, sun.z))), 0.0);
    vec3 zenith  = vec3(0.011, 0.032, 0.060);
    vec3 middle  = vec3(0.036, 0.098, 0.160);
    vec3 horizon = mix(vec3(0.105, 0.205, 0.285), vec3(0.78, 0.44, 0.19), pow(toSun, 7.0));
    vec3 c = mix(middle, zenith, smoothstep(0.08, 0.75, up));
    c = mix(horizon, c, smoothstep(0.0, mix(0.12, 0.17, pow(toSun, 2.0)), up));
    float s = max(dot(d, sun), 0.0);
    c += vec3(1.0, 0.60, 0.26) * (pow(s, 60.0) * 0.14 + pow(s, 500.0) * 0.08);
    return c;
  }`,
  night: /* glsl */ `
  vec3 skyOf(vec3 d, vec3 sun) {
    float up = max(d.y, 0.0), s = max(dot(d, sun), 0.0);
    vec3 c = mix(vec3(.022, .042, .058), vec3(.0035, .0095, .0165), smoothstep(0.0, .34, up));
    c += vec3(.62, .74, .84) * (pow(s, 14.0) * .022 + pow(s, 160.0) * .030);          // the air round the moon
    return c;
  }`,
  aurora: /* glsl */ `
  vec3 skyOf(vec3 d, vec3 sun) {
    float up = max(d.y, 0.0);
    vec3 c = mix(vec3(.017, .038, .042), vec3(.0035, .0095, .0145), smoothstep(0.0, .40, up));
    return c + vec3(.05, .12, .08) * exp(-up * 9.0) * .16;
  }`,
  hall: /* glsl */ `
  vec3 skyOf(vec3 d, vec3 sun) {
    float toSun = .5 + .5 * dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), normalize(vec3(sun.x, 0.0, sun.z)));
    vec3 c = mix(vec3(.029, .026, .023), vec3(.150, .122, .087), toSun * toSun) * mix(.70, 1.35, smoothstep(-.1, .55, d.y));
    return c + vec3(1.0, .82, .56) * .42 * pow(max(dot(d, sun), 0.0), 5.0);
  }`,
}

/* Curtains of light, standing on a ring far beyond the clouds. */
export const AURORA_GLSL = /* glsl */ `
  float curtain(vec2 p, float time) {
    vec2 q = p * .021 + vec2(time * .0011, 0.0);
    float bend = textureLod(noise, vec3(q * .6, .31 + time * .0007), 0.0).r;
    float n = textureLod(noise, vec3(q + bend * .22, .73), 0.0).r;
    float fold = 1.0 - smoothstep(0.0, .026, abs(n - .55));
    float second = 1.0 - smoothstep(0.0, .018, abs(n - .38));
    return fold + second * .55;
  }
  vec3 auroraOf(vec3 d, float time, float jitter) {
    if (d.y < .012) return vec3(0.0);
    vec3 sum = vec3(0.0);
    for (int i = 0; i < 22; i++) {
      float h = (float(i) + jitter) / 22.0;
      vec2 at = d.xz / (d.y + .035) * (1.0 + h * 1.35) * 2.6;
      float rays = textureLod(noise, vec3(at * .20, time * .004), 0.0).g;
      float body = curtain(at, time) * mix(.10, 1.9, rays * rays);
      float high = smoothstep(0.0, .07, h) * exp(-h * 3.6);
      sum += body * high * mix(vec3(.30, .74, .47), vec3(.17, .43, .46), smoothstep(.05, .75, h));
    }
    return sum * .30 * smoothstep(.012, .10, d.y) * mix(1.0, .55, smoothstep(.35, .9, d.y));
  }`

/* Drawn at full sharpness over the soft sky. */
export const STARS_GLSL = /* glsl */ `
  vec3 chance(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  vec3 starsAt(vec3 d, float time, float crowd) {
    vec3 a = abs(d), sum = vec3(0.0);
    float face = a.x > a.y && a.x > a.z ? (d.x > 0.0 ? 1.0 : 2.0) : a.y > a.z ? (d.y > 0.0 ? 3.0 : 4.0) : (d.z > 0.0 ? 5.0 : 6.0);
    vec2 uv = face < 2.5 ? d.yz / a.x : face < 4.5 ? d.xz / a.y : d.xy / a.z;
    float pixel = max(length(fwidth(d)), 1e-5);
    for (int k = 0; k < 2; k++) {
      float cells = k == 0 ? 30.0 : 74.0;
      vec2 g = uv * cells, c = floor(g);
      vec3 r = chance(vec3(c + 200.0, face * 17.0 + float(k) * 7.0)), r2 = chance(vec3(c.yx + 400.0, face * 11.0 + float(k)));
      if (r.z > crowd * (k == 0 ? .55 : .85)) continue;
      float far = length(g - c - .15 - r.xy * .7) / cells;
      float bright = (k == 0 ? 1.5 : .42) * mix(.25, 1.0, r2.x * r2.x);
      float wide = max(pixel * .62, k == 0 ? .0011 * (.5 + r2.x) : .0006);
      float shine = exp(-far * far / (wide * wide)) * min(1.0, 1.3 * wide / (pixel * .62));
      shine *= .78 + .22 * sin(time * (.7 + r2.y * 1.8) + r2.z * 40.0);
      sum += shine * bright * mix(vec3(.74, .88, 1.0), vec3(1.0, .88, .70), r2.y);
    }
    return sum;
  }`
