// Earth from 400 km: one dome, ray-traced sphere in the fragment shader, so the limb is perfectly round and razor thin.
// Ground, seas, clouds and cities are painted once into two pictures on the GPU (all procedural, an imagined coastline),
// then lit live: relief toward the sun, cloud shadows, sun glint, twilight band, air glow, city lights on the night side.
import * as THREE from 'three';

const N = `float hh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p, vec2 per){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.); vec2 a = mod(i, per), b = mod(i + 1., per); return mix(mix(hh(a), hh(vec2(b.x, a.y)), f.x), mix(hh(vec2(a.x, b.y)), hh(b), f.x), f.y); }
float fb(vec2 u, vec2 per, float s){ float r = 0., a = .5; for (int i = 0; i < 7; i++){ r += a * vn(u * per + s * 7.3, per); per *= 2.; a *= .52; s += 3.1; } return r; }`;

function paint(renderer, w, h, body) {
  const rt = new THREE.WebGLRenderTarget(w, h, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, anisotropy: 8 });
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `precision highp float; varying vec2 vU; ${N}\nvoid main(){ vec2 u = vU; ${body} }` });
  const sc = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; sc.add(q); const xr = renderer.xr.enabled, prev = renderer.getRenderTarget(); renderer.xr.enabled = false; renderer.setRenderTarget(rt); renderer.render(sc, new THREE.Camera()); renderer.setRenderTarget(prev); renderer.xr.enabled = xr; m.dispose(); q.geometry.dispose(); return rt;
}

export function createEarth({ root, renderer, sunDir, low }) {
  // base picture: 120 x 60 degrees of ground track. R height, G dryness, B weather systems, A where people live
  const base = paint(renderer, low ? 1024 : 2048, low ? 512 : 1024, `
  vec2 w = vec2(fb(u, vec2(6., 3.), 1.), fb(u, vec2(6., 3.), 5.)) - .5; float h = fb(u + w * .13, vec2(5., 3.), 9.); float ridge = 1. - abs(fb(u + w * .05, vec2(12., 6.), 21.) * 2. - 1.); h = h + (ridge - .75) * .16;
  float dry = fb(u + w * .1, vec2(4., 2.), 33.);
  vec2 cw = vec2(fb(u, vec2(4., 2.), 41.), fb(u, vec2(4., 2.), 47.)) - .5; vec2 cu = u + cw * .3; cu.y += .02 * sin(u.x * 12.566);
  // two great spiral lows
  vec2 c1 = (u - vec2(.3, .62)) * vec2(2., 1.), c2 = (u - vec2(.78, .3)) * vec2(2., 1.); float r1 = length(c1), r2 = length(c2), s1 = exp(-r1 * r1 * 60.), s2 = exp(-r2 * r2 * 45.);
  float sp = s1 * (.5 + .5 * cos(atan(c1.y, c1.x) * 2. + log(r1 + .004) * 7.)) + s2 * (.5 + .5 * cos(atan(c2.y, c2.x) * 2. - log(r2 + .004) * 6.));
  float cl = fb(cu, vec2(8., 4.), 53.) * .75 + fb(cu + cw * .1, vec2(26., 13.), 59.) * .35; cl = cl + sp * .3 - (1. - smoothstep(.0, .012, r1)) * .5; 
  float ppl = fb(u, vec2(14., 7.), 71.); gl_FragColor = vec4(h, dry, clamp(cl, 0., 1.), ppl);`);
  // detail tile. R lumps, G ridges, B billows, A street-light grain
  const tile = paint(renderer, 512, 512, `float a = fb(u, vec2(6.), 3.); float r = 1. - abs(fb(u, vec2(9.), 13.) * 2. - 1.); vec2 w = vec2(fb(u, vec2(5.), 23.), fb(u, vec2(5.), 29.)) - .5; float b = 1. - abs(fb(u + w * .1, vec2(11.), 37.) * 2. - 1.); b = b * .6 + a * .45;
  float g = 0.; for (int i = 0; i < 3; i++){ vec2 q = u * (48. * pow(2., float(i))), c = floor(q); float k = hh(c + float(i) * 17.); vec2 o = vec2(hh(c + 3.), hh(c + 9.)) * .6 + .2; g += smoothstep(.34, .0, length(fract(q) - o)) * step(.62, k) * (.4 + k * .6); }
  float road = smoothstep(.965, 1., 1. - abs(fb(u + w * .06, vec2(8.), 61.) * 2. - 1.)); gl_FragColor = vec4(a, r, b, clamp(g * .8 + road * .5, 0., 1.));`);
  const U = { uB: { value: base.texture }, uT: { value: tile.texture }, uSun: { value: V(sunDir) }, uS: { value: 0 }, uC: { value: 0 } };
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthTest: false, depthWrite: false, transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: U, toneMapped: true,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; gl_Position.z = p.w * .99998; }',
    fragmentShader: `precision highp float; varying vec3 vD; uniform sampler2D uB, uT; uniform vec3 uSun; uniform float uS, uC; const float K = 1.0628; const float H = .00165;
vec2 toUv(vec3 n){ return vec2(atan(-n.z, n.y), asin(clamp(n.x, -1., 1.))); }
vec4 baseAt(vec2 g){ return texture2D(uB, vec2(g.x * .47746, g.y * .95493 + .5)); }
float cloudAt(vec2 g, out float raw){ g.x -= uC; vec4 b = baseAt(g); float d = texture2D(uT, g * 5.3).b, e = texture2D(uT, g.yx * 23. + .3).b, f = texture2D(uT, g * 79.).b; float c = b.b + (d - .72) * .62 + (e - .72) * .46 + (f - .72) * .26; raw = c; return smoothstep(.672, .86, c); }
float landAt(vec2 g, out vec4 b){ b = baseAt(g); return b.r + (texture2D(uT, g * 4.1).r - .5) * .10 + (texture2D(uT, g * 19.).r - .5) * .05 + (texture2D(uT, g.yx * 71.).r - .5) * .022; }
vec3 dusk(float x){ return mix(vec3(1., .30, .07), vec3(1., .96, .90), smoothstep(-.02, .11, x)); } // sunlight reddens through long air
void main(){
  vec3 d = normalize(vD); float b = K * d.y, disc = b * b - (K * K - 1.); vec3 col = vec3(0.); float cover = 0., edge = 0.; vec3 L = uSun;
  if (d.y < 0. && disc > 0.) {
    float t = -b - sqrt(disc); vec3 n = vec3(0., K, 0.) + d * t; float ndl = dot(n, L), ndv = max(-dot(n, d), 0.); vec2 g = toUv(n); g.x += uS;
    vec3 lt = L - n * ndl; vec2 lg = vec2(-lt.z, lt.x) / max(length(lt), .1); vec4 bs; float hgt = landAt(g, bs); vec4 b2; float hs = landAt(g + lg * .0035, b2);
    float land = smoothstep(.694, .699, hgt), coast = smoothstep(.662, .697, hgt); float up = clamp((hgt - .70) * 6.5, 0., 1.), rid = texture2D(uT, g * 13.).g;
    // ground colours, muted the way they look through air
    vec3 forest = vec3(.022, .060, .020), grass = vec3(.085, .110, .036), sand = vec3(.30, .225, .14), rock = vec3(.17, .135, .105), snow = vec3(.78, .82, .86); float dr = smoothstep(.61, .76, bs.g + (texture2D(uT, g * 3.).r - .5) * .22);
    vec3 alb = mix(forest, grass, smoothstep(.45, .66, bs.g + (rid - .7) * .3)); alb = mix(alb, sand, dr); alb *= mix(vec3(1.), mix(vec3(1.25, .82, .62), vec3(.86, .95, 1.), smoothstep(.45, .7, texture2D(uT, g * 6.3 + .4).r)), dr); alb = mix(alb, rock, smoothstep(.35, .7, up + (rid - .7) * .5)); alb = mix(alb, snow, smoothstep(.72, .85, up + (rid - .72) * .7)); alb *= (.45 + 1. * texture2D(uT, g * 47.).r) * (.6 + .5 * rid);
    vec3 sea = mix(vec3(.0035, .017, .052), vec3(.012, .085, .11), coast * coast * coast * .6); alb = mix(sea, alb, land);
    float relief = 1. + land * clamp((hgt - hs) * 26., -.75, 1.1); float sun = max(ndl, 0.); vec3 sc = dusk(ndl); float cr, cr2, sh = cloudAt(g + lg * .006, cr2), cl = cloudAt(g, cr);
    float day = smoothstep(-.01, .06, ndl); vec3 lit = alb * sun * sc * relief * (1. - sh * .62) * 3.6 + alb * vec3(.35, .55, 1.) * .22 * smoothstep(-.1, .2, ndl);
    // sun on the water
    vec3 hv = normalize(L - d); float nh = max(dot(n, hv), 0.), gl = pow(nh, 900.) * 1.8 + pow(nh, 110.) * .34; float ruf = .65 + .7 * texture2D(uT, g * 9.).r; lit += sc * gl * ruf * (1. - land) * (1. - cl) * day * 1.6;
    // clouds with their own relief
    float ce = clamp((cr - cr2) * 3.4, -.55, .9); vec3 cc = sc * (.09 + sun * 2.5) * (.86 + ce) * day + vec3(.06, .09, .15) * smoothstep(-.12, .15, ndl); lit = mix(lit, cc, cl * .96);
    // night: towns glow through gaps, moonlit cloud tops barely there
    float nt = 1. - smoothstep(-.13, .015, ndl), town = smoothstep(.60, .78, bs.a + coast * .06 - up * .2 - dr * .10) * land * smoothstep(.02, .2, ndv); vec3 lights = vec3(1., .66, .30) * (texture2D(uT, g * 17.).a * .8 + texture2D(uT, g * 43.).a * .8) * town * 2.8 + vec3(1., .6, .28) * town * town * .05; lit += lights * nt * (1. - cl * .85) + nt * vec3(.0035, .005, .010) * (1. + cl * 3.);
    // air in front of the ground: blue haze thickening to the limb, copper along the day-night line
    float path = 1. / max(ndv, .055), haze = 1. - exp(-.085 * path); vec3 sky = mix(vec3(1., .34, .10) * .5, vec3(.20, .43, 1.) * .92, smoothstep(-.05, .16, ndl)) * smoothstep(-.12, .12, ndl); col = lit * exp(-vec3(.03, .055, .12) * path) + sky * haze * (.25 + sun * 1.1); cover = 1.;
    edge = smoothstep(0., .0012, disc); cover = edge; col *= edge;
  }
  // limb: density falls off with height, colour runs white-blue to deep blue, orange and red where the sun is setting
  if (d.y < .0) { float hm = max(sqrt(max(K * K - b * b, 0.)) - 1., 0.); vec3 q = normalize(vec3(0., K, 0.) + d * max(-b, 0.)); float s = dot(q, L); float miss = 1. - edge; float z = hm / H;
    float den = exp(-z * .62), hi = exp(-z * .16) * .16; vec3 day = vec3(.30, .56, 1.) * den * 1.5 + vec3(.10, .26, 1.) * hi; vec3 set = mix(vec3(1.2, .28, .04), vec3(.95, .55, .22), smoothstep(0., 1.6, z)); set = mix(set, vec3(.20, .42, .95), smoothstep(1.4, 4.2, z)) * (den * 1.1 + hi * .9);
    float dl = smoothstep(.02, .28, s), tw = smoothstep(-.17, .02, s) * (1. - dl); vec3 a = day * dl + set * tw; a += vec3(.10, .34, .12) * exp(-pow((z - 9.) / 1.5, 2.)) * .10 * (1. - smoothstep(-.12, .1, s)); // faint green airglow
    col += a * miss; cover = max(cover, clamp(den * miss * .9, 0., 1.)); }
  gl_FragColor = vec4(col, cover);
#include <tonemapping_fragment>
#include <colorspace_fragment>
  gl_FragColor.rgb += (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) - .5) / 255. * cover;
}` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16, 0, Math.PI * 2, Math.PI * 0.49, Math.PI * 0.51), m); mesh.frustumCulled = false; mesh.renderOrder = -60; mesh.name = 'earth'; root.add(mesh);
  return { mesh, uniforms: U, maps: [base, tile], update(t) { U.uS.value = (0.35 + t * 0.00115) % 2.0944; U.uC.value = (t * 0.00006) % 2.0944; }, dispose() { base.dispose(); tile.dispose(); } }; // real ground speed: about 4 degrees a minute
}
const V = d => { const v = d.clone(); v.y = Math.min(v.y, 0.125); return v.normalize(); }; // the sun sits a touch lower for the ground, so the day-night line crosses the view

/** hard white sun: core, thin rays, wide faint halo. No bloom pass, one quad. */
export function createSun(root, sunDir) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uD: { value: sunDir.clone() } },
    vertexShader: 'varying vec2 vP; uniform vec3 uD; void main(){ vP = position.xy; vec4 c = vec4(mat3(viewMatrix) * uD * 3600., 1.); c.xy += position.xy * 1500.; gl_Position = projectionMatrix * c; }',
    fragmentShader: 'varying vec2 vP; void main(){ float r = length(vP); float a = atan(vP.y, vP.x); float core = smoothstep(.021, .015, r); float ray = pow(max(cos(a * 3. + .4), 0.), 160.) + .6 * pow(max(cos(a * 2. + 1.3), 0.), 220.); float g = .0016 / (r * r + .0006) * .62 + ray * exp(-r * 6.) * .5 + exp(-r * 4.5) * .20; g *= smoothstep(1., .55, r); gl_FragColor = vec4(vec3(1., .97, .92) * (core * 1.2 + g), 1.); }' }));
  m.frustumCulled = false; m.renderOrder = 3; m.name = 'sun'; root.add(m); return m;
}
