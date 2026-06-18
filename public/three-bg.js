import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const container = document.getElementById('three-bg-container');

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: "high-performance",
  alpha: false
});
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x1a0500, 0.04);
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 400);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.04;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.5;
controls.minDistance = 2;
controls.maxDistance = 20;
controls.enablePan = true;
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));

// Intense bloom for the grill/fire effect
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(innerWidth, innerHeight),
  1.5, // intensity
  0.4, // radius
  0.1  // threshold
);
composer.addPass(bloomPass);

// Heatwave distortion & film grain shader
const heatwaveShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uDistortion: { value: 0.015 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `
  uniform sampler2D tDiffuse;
  uniform float uTime;
  uniform float uDistortion;
  varying vec2 vUv;

  float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }

  void main(){
    vec2 uv = vUv;
    
    // Heat wave distortion (wavy y-axis based on time and y-pos)
    float wave = sin(uv.y * 20.0 - uTime * 5.0) * uDistortion * (uv.y + 0.2);
    uv.x += wave;

    vec2 d = uv - .5;
    float r2 = dot(d,d);
    float caStr = 0.003 * r2;
    vec4 col;
    
    // Chromatic aberration
    col.r = texture2D(tDiffuse, uv + d * caStr).r;
    col.g = texture2D(tDiffuse, uv).g;
    col.b = texture2D(tDiffuse, uv - d * caStr).b;
    col.a = 1.0;

    // Vignette
    col.rgb *= smoothstep(0.8, 0.2, r2);

    // Grain
    float grain = (hash(uv * 800.0 + uTime * 100.0) - 0.5) * 0.04;
    col.rgb += grain;

    // Extra red tint
    col.r += 0.02;

    gl_FragColor = col;
  }
`
};
const heatwavePass = new ShaderPass(heatwaveShader);
composer.addPass(heatwavePass);
composer.addPass(new OutputPass());

// Lighting (Grill Atmosphere)
const ambientLight = new THREE.AmbientLight(0x3a1005, 1.5);
scene.add(ambientLight);

const fireLight = new THREE.PointLight(0xff4400, 50, 20);
fireLight.position.set(0, -3, 0);
fireLight.castShadow = true;
scene.add(fireLight);

const fillLight = new THREE.DirectionalLight(0x442211, 2);
fillLight.position.set(5, 5, 5);
scene.add(fillLight);

// procedural Meat Chicky logo geometry
const meatChickyGroup = new THREE.Group();

// Bone
const boneGeo = new THREE.CylinderGeometry(0.15, 0.15, 2.5, 16);
const boneMat = new THREE.MeshStandardMaterial({ color: 0xeae4d3, roughness: 0.8 });
const bone = new THREE.Mesh(boneGeo, boneMat);
bone.position.y = -0.5;
bone.castShadow = true;
bone.receiveShadow = true;
meatChickyGroup.add(bone);

// Bone Ends
const endGeo = new THREE.SphereGeometry(0.25, 16, 16);
const boneEnd1 = new THREE.Mesh(endGeo, boneMat);
boneEnd1.position.set(-0.15, -1.75, 0);
boneEnd1.castShadow = true;
meatChickyGroup.add(boneEnd1);

const boneEnd2 = new THREE.Mesh(endGeo, boneMat);
boneEnd2.position.set(0.15, -1.75, 0);
boneEnd2.castShadow = true;
meatChickyGroup.add(boneEnd2);

// Meat
const meatGeo = new THREE.SphereGeometry(1.2, 32, 32);
const pos = meatGeo.attributes.position;
for(let i=0; i<pos.count; i++) {
   let y = pos.getY(i);
   let scale = 1.0;
   if (y < 0) {
      scale = 1.0 + y * 0.6; // Taper towards bone
   } else {
      scale = 1.0 - y * 0.1; // Slightly flatten top
   }
   
   // Add some bumpy texture to the meat
   let bump = (Math.sin(pos.getX(i)*10) * Math.cos(pos.getZ(i)*10)) * 0.05;
   
   pos.setX(i, (pos.getX(i) * scale) + bump);
   pos.setZ(i, (pos.getZ(i) * scale) + bump);
   if (y > 0) {
      pos.setY(i, y * 1.1 + bump); 
   }
}
meatGeo.computeVertexNormals();

const meatMat = new THREE.MeshStandardMaterial({ 
   color: 0x7a1e05, 
   roughness: 0.3,
   metalness: 0.1,
   emissive: 0x220500,
});
const meat = new THREE.Mesh(meatGeo, meatMat);
meat.position.y = 0.5;
meat.castShadow = true;
meat.receiveShadow = true;
meatChickyGroup.add(meat);

// Add grill marks to the meat using a simple shader or texture? Let's use a procedural texture via shader for grill marks
const grillShaderMat = new THREE.ShaderMaterial({
    uniforms: {
        baseColor: { value: new THREE.Color(0x7a1e05) },
        markColor: { value: new THREE.Color(0x1a0500) },
        lightPos: { value: fireLight.position }
    },
    vertexShader: `
        varying vec3 vPos;
        varying vec3 vNormal;
        void main() {
            vPos = position;
            vNormal = normalMatrix * normal;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
    `,
    fragmentShader: `
        uniform vec3 baseColor;
        uniform vec3 markColor;
        varying vec3 vPos;
        varying vec3 vNormal;
        
        void main() {
            // Diagonal grill marks
            float mark = sin(vPos.x * 5.0 + vPos.y * 5.0);
            float isMark = smoothstep(0.8, 0.9, mark);
            vec3 finalColor = mix(baseColor, markColor, isMark);
            
            // Simple lighting
            float diffuse = max(dot(normalize(vNormal), vec3(0.0, 1.0, 1.0)), 0.2);
            gl_FragColor = vec4(finalColor * diffuse, 1.0);
        }
    `
});
// actually standard material looks better with the lights, let's just stick to meatMat for simplicity and add a rim light

meatChickyGroup.rotation.z = Math.PI / 6;
meatChickyGroup.position.y = 1;
scene.add(meatChickyGroup);

// Grill Grid Floor
const gridGeo = new THREE.PlaneGeometry(20, 20, 20, 20);
const gridMat = new THREE.MeshStandardMaterial({
    color: 0x111111,
    metalness: 0.8,
    roughness: 0.2,
    wireframe: true
});
const grid = new THREE.Mesh(gridGeo, gridMat);
grid.rotation.x = -Math.PI / 2;
grid.position.y = -2;
grid.receiveShadow = true;
scene.add(grid);


// Embers Particle System
const PNUM = 1200;
const pPos = new Float32Array(PNUM * 3);
const pVel = new Float32Array(PNUM * 3);
const pSizes = new Float32Array(PNUM);
for (let i = 0; i < PNUM; i++) {
  pPos[i * 3] = (Math.random() - 0.5) * 15;
  pPos[i * 3 + 1] = -3 + Math.random() * 10;
  pPos[i * 3 + 2] = (Math.random() - 0.5) * 15;
  pVel[i * 3] = (Math.random() - 0.5) * 0.03;
  pVel[i * 3 + 1] = 0.02 + Math.random() * 0.08; // Stream upwards
  pVel[i * 3 + 2] = (Math.random() - 0.5) * 0.03;
  pSizes[i] = 0.03 + Math.random() * 0.1;
}
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
pGeo.setAttribute('size', new THREE.BufferAttribute(pSizes, 1));
const pMat = new THREE.ShaderMaterial({
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  uniforms: {
    uColor: { value: new THREE.Color(0xff6600) },
    uTime: { value: 0 },
  },
  vertexShader: `
  attribute float size;
  varying float vAlpha;
  uniform float uTime;
  void main(){
    vec4 mv = modelViewMatrix * vec4(position,1.0);
    float d = length(mv.xyz);
    vAlpha = smoothstep(15.0, 2.0, d) * (0.3 + 0.7 * sin(uTime * 3.0 + position.y * 5.0)); // Flicker
    gl_PointSize = size * 300.0 / d;
    gl_Position = projectionMatrix * mv;
  }
`,
  fragmentShader: `
  uniform vec3 uColor;
  varying float vAlpha;
  void main(){
    float d = length(gl_PointCoord - 0.5);
    if(d > 0.5) discard;
    float a = smoothstep(0.5, 0.0, d);
    // Add bright core to embers
    vec3 coreColor = mix(uColor, vec3(1.0, 1.0, 0.5), smoothstep(0.3, 0.0, d));
    gl_FragColor = vec4(coreColor, a * vAlpha);
  }
`
});
const particleMesh = new THREE.Points(pGeo, pMat);
scene.add(particleMesh);

function updateParticles(t) {
  const buf = pGeo.attributes.position.array;
  for (let i = 0; i < PNUM; i++) {
    const b = i * 3;
    buf[b] += pVel[b] + Math.sin(t * 2.0 + buf[b+1]) * 0.01; // sway
    buf[b + 1] += pVel[b + 1];
    buf[b + 2] += pVel[b + 2] + Math.cos(t * 1.5 + buf[b+1]) * 0.01;
    
    // Reset if too high
    if (buf[b + 1] > 8) {
      buf[b] = (Math.random() - 0.5) * 10;
      buf[b + 1] = -3;
      buf[b + 2] = (Math.random() - 0.5) * 10;
    }
  }
  pGeo.attributes.position.needsUpdate = true;
}


window.toggleThreeBg = function(show) {
  if (show) {
    container.classList.remove('hidden');
    document.body.style.background = '#0d0200';
  } else {
    container.classList.add('hidden');
    document.body.style.background = '';
  }
};

camera.position.set(0, 2, 8);
controls.update();
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  
  if (container.classList.contains('hidden')) {
      clock.getDelta();
      return;
  }
  
  const t = clock.getElapsedTime();
  
  // Animate drumstick
  meatChickyGroup.position.y = 1 + Math.sin(t * 2) * 0.2;
  meatChickyGroup.rotation.y = t * 0.5;
  meatChickyGroup.rotation.x = Math.sin(t) * 0.1;
  
  // Flicker fire light
  fireLight.intensity = 40 + Math.sin(t * 15) * 10 + Math.random() * 5;
  fireLight.position.x = Math.sin(t * 3) * 0.5;
  fireLight.position.z = Math.cos(t * 4) * 0.5;
  
  updateParticles(t);
  
  heatwavePass.uniforms.uTime.value = t;
  pMat.uniforms.uTime.value = t;
  
  controls.update();
  composer.render();
}

window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  bloomPass.resolution.set(innerWidth, innerHeight);
});
animate();
