import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const hero = document.querySelector('.hero');
const wrap = document.querySelector('.tooth-wrap');
const canvas = document.querySelector('.tooth-3d');
const line = document.querySelector('.scan-line');
let renderer;

try {
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 20);
  camera.position.set(0, 1.45, 5);
  camera.lookAt(0, 0, 0);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room);
  scene.environment = environment.texture;
  room.dispose();
  pmrem.dispose();
  scene.environmentIntensity = .62;
  const key = new THREE.DirectionalLight(0xffffff, 1.15);
  key.position.set(-3, 5, 5);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xb4ddf5, .6);
  fill.position.set(4, 1, -3);
  scene.add(fill);
  const group = new THREE.Group();
  scene.add(group);
  const uniforms = { scanY: { value: .5 }, meshAmount: { value: 1 }, canvasHeight: { value: 1 } };
  const enamel = 0xd3dee7;
  const material = new THREE.MeshPhysicalMaterial({ color: enamel, roughness: .3, clearcoat: 1, clearcoatRoughness: .08 });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    const patch = (stage, chunk, code) => {
      shader[stage] = shader[stage].replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);
    };
    patch('vertexShader', 'common', 'varying vec3 toothPosition, toothRight, toothUp;');
    patch('vertexShader', 'begin_vertex', `toothPosition = position;
      toothRight = normalMatrix * vec3(1.0,0.0,0.0);
      toothUp = normalMatrix * vec3(0.0,1.0,0.0);`);
    patch('fragmentShader', 'common', `
      varying vec3 toothPosition, toothRight, toothUp;
      uniform float scanY, meshAmount, canvasHeight;
      float segmentDistance(vec2 p, vec2 a, vec2 b) {
        vec2 pa = p-a, ba = b-a;
        return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.0,1.0));
      }
      // The K, engraved on the front surface only.
      float engraving(vec2 p) {
        float k = min(segmentDistance(p, vec2(-.36,.50), vec2(-.33,-.30)),
                  min(segmentDistance(p, vec2(-.33,-.30), vec2(.20,.50)),
                      segmentDistance(p, vec2(-.085,.07), vec2(.27,-.38))));
        return (1.0-smoothstep(.002,.022,k)) * smoothstep(.16,.26,toothPosition.z);
      }`);
    // Tilt the normal along the groove walls so they catch light like carved enamel.
    patch('fragmentShader', 'normal_fragment_maps', `
      float groove = engraving(toothPosition.xy);
      vec2 e = vec2(.003, 0.0);
      vec2 slope = vec2(engraving(toothPosition.xy+e.xy)-engraving(toothPosition.xy-e.xy),
                        engraving(toothPosition.xy+e.yx)-engraving(toothPosition.xy-e.yx)) / .006;
      normal = normalize(normal + .011 * (slope.x*toothRight + slope.y*toothUp));`);
    patch('fragmentShader', 'clearcoat_normal_fragment_begin', 'clearcoatNormal = normal;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight *= mix(vec3(1.0), vec3(.50,.62,.72), groove);
      vec2 gridCoord = vec2(atan(toothPosition.x,toothPosition.z) * 11.1408, toothPosition.y * 32.0);
      // The atan seam would otherwise read as one very wide line at the back.
      vec2 width = max(fwidth(vec2(atan(toothPosition.x,abs(toothPosition.z)) * 11.1408, gridCoord.y)), vec2(.0001));
      vec2 lines = 1.0-smoothstep(.35, 1.25, abs(fract(gridCoord + .5)-.5) / width);
      // Let lines dissolve where they get closer than the pixels can separate.
      lines *= 1.0-smoothstep(.16, .42, width);
      float grid = max(lines.x, lines.y);
      float facing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
      float light = dot(outgoingLight, vec3(.33));
      vec3 scan = mix(vec3(.004,.075,.16), vec3(.07,.40,.54), smoothstep(.25,.95,light));
      scan += vec3(.5,.8,.9) * smoothstep(.95,1.5,light);
      scan += vec3(.03,.36,.46) * pow(1.0-facing, 3.0);
      scan = mix(scan, vec3(.20,.84,.95), grid*.5);
      scan = mix(scan, vec3(.45,1.0,1.0), groove);
      float reveal = step(gl_FragCoord.y / canvasHeight, 1.0-scanY) * meshAmount;
      outgoingLight = mix(outgoingLight, scan, reveal);
      #include <opaque_fragment>`);
  };
  let ready = false;
  // Three-quarter view: the K, one side and the rear roots.
  const restAngle = -.36;
  function render() {
    if (!ready || renderer.getContext().isContextLost()) return;
    const rect = canvas.getBoundingClientRect();
    const beam = line.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    uniforms.scanY.value = THREE.MathUtils.clamp((beam.top - rect.top) / rect.height, 0, 1);
    uniforms.canvasHeight.value = renderer.domElement.height;
    const state = window.toothSceneState || { turn: 0, mesh: 1, reduced: false };
    const eased = state.turn * state.turn * (3 - 2 * state.turn);
    group.rotation.y = restAngle + (state.reduced ? 0 : eased * Math.PI * 2);
    uniforms.meshAmount.value = state.mesh;
    material.color.set(hero.dataset.selected === 'blanqueamiento' ? 0xf4f9fc : enamel);
    renderer.render(scene, camera);
  }
  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(rect.width, rect.height, false);
    const aspect = rect.width / rect.height;
    // Fit the height, or the widest diagonal of the turn on narrow screens.
    const halfHeight = Math.max(.86, .75 / aspect);
    camera.left = -halfHeight * aspect; camera.right = halfHeight * aspect;
    camera.top = halfHeight; camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
    render();
  }
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); hero.classList.remove('tooth-3d-ready'); });
  canvas.addEventListener('webglcontextrestored', () => { hero.classList.add('tooth-3d-ready'); resize(); });
  window.addEventListener('toothscenechange', render);
  window.addEventListener('resize', resize);
  hero.addEventListener('click', render);
  new GLTFLoader().load('models/molar.glb', gltf => {
    gltf.scene.traverse(object => { if (object.isMesh) object.material = material; });
    group.add(gltf.scene);
    ready = true;
    hero.classList.add('tooth-3d-ready');
    resize();
    window.settleTooth();
    // Follow the CSS-driven introductory scan until its animation finishes.
    function followIntro() {
      const end = performance.now() + 1700;
      function introFrame(now) { render(); if (now < end) requestAnimationFrame(introFrame); }
      requestAnimationFrame(introFrame);
    }
    if (document.documentElement.dataset.intro === 'ready') followIntro();
    else {
      const observer = new MutationObserver(() => {
        if (document.documentElement.dataset.intro === 'ready') { observer.disconnect(); followIntro(); }
      });
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-intro'] });
    }
  }, undefined, window.settleTooth);
} catch (error) {
  // The photographs stay visible when WebGL is unavailable.
  window.settleTooth();
}
