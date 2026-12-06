import * as THREE from 'three';
import { slotX, slots, trailOffsets } from '../model/round';
import type { BoardFrame } from '../model/round';

const cupProfile = [
  [0.79, 0.02],
  [0.9, 0.02],
  [0.953, 0.059],
  [0.972, 0.118],
  [0.961, 0.18],
  [0.926, 0.223],
  [0.868, 0.253],
  [0.815, 0.314],
  [0.762, 0.406],
  [0.701, 0.54],
  [0.635, 0.725],
  [0.582, 0.94],
  [0.552, 1.14],
  [0.547, 1.353],
  [0.532, 1.49],
  [0.5, 1.57],
  [0.455, 1.618],
  [0.38, 1.65],
  [0.22, 1.667],
  [0, 1.667],
  [0, 1.563],
  [0.37, 1.563],
  [0.446, 1.515],
  [0.47, 1.42],
  [0.478, 1.19],
  [0.502, 0.99],
  [0.554, 0.76],
  [0.633, 0.55],
  [0.728, 0.37],
  [0.82, 0.225],
  [0.876, 0.155],
  [0.869, 0.077],
  [0.79, 0.02],
];
const markColors = { found: 0xf3c472, missed: 0xb66e87 };

function tableTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(size, size);
  let seed = 7943;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const grain = (seed >>> 26) / 5;
      const vein = 3.5 * Math.sin((x + 3 * y) / 26 + Math.sin(y / 17));
      const tone = 239 + grain + vein;
      const index = (y * size + x) * 4;
      image.data.set([tone, tone, tone, 255], index);
    }
  }
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(5, 5);
  return texture;
}

function cupMeshes() {
  const shape = new THREE.LatheGeometry(
    cupProfile.map(([radius, height]) => new THREE.Vector2(radius, height)),
    80,
  );
  const points = shape.attributes.position;
  for (let index = 0; index < points.count; index += 1) {
    const x = points.getX(index);
    const y = points.getY(index);
    const z = points.getZ(index);
    const flute = 1 + 0.019 * Math.cos(16 * Math.atan2(x, z)) * Math.sin((y * Math.PI) / 1.74);
    points.setXYZ(index, x * flute, y, z * flute);
  }
  shape.computeVertexNormals();

  const ceramic = new THREE.MeshPhysicalMaterial({
    color: 0x5d2294,
    roughness: 0.28,
    metalness: 0.14,
    clearcoat: 0.84,
    clearcoatRoughness: 0.17,
  });
  const brass = new THREE.MeshStandardMaterial({
    color: 0xecc285,
    metalness: 0.68,
    roughness: 0.28,
  });
  const lavender = new THREE.MeshStandardMaterial({
    color: 0xe0b886,
    metalness: 0.55,
    roughness: 0.3,
  });
  const foot = new THREE.TorusGeometry(0.968, 0.02, 8, 80);
  const line = new THREE.TorusGeometry(0.904, 0.011, 8, 80);
  const crown = new THREE.TorusGeometry(0.503, 0.012, 8, 80);

  const cups = slots.map(() => {
    const cup = new THREE.Group();
    const body = new THREE.Mesh(shape, ceramic);
    body.castShadow = true;
    body.receiveShadow = true;
    cup.add(body);
    for (const [geometry, material, height] of [
      [foot, brass, 0.124],
      [line, brass, 0.235],
      [crown, lavender, 1.572],
    ] as const) {
      const ring = new THREE.Mesh(geometry, material);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = height;
      cup.add(ring);
    }
    return cup;
  });
  const trails = Array.from({ length: trailOffsets.length * 2 }, () => {
    const trail = new THREE.Mesh(
      shape,
      new THREE.MeshBasicMaterial({ color: 0x7e42ae, transparent: true, depthWrite: false }),
    );
    trail.visible = false;
    return trail;
  });
  return { cups, trails };
}

export function createScene(canvas: HTMLCanvasElement, opening: BoardFrame, onReady: () => void) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const reflectionStudio = new THREE.Scene();
  reflectionStudio.background = new THREE.Color(0x261533);
  const stripes = new THREE.PlaneGeometry(1, 1);
  function lightStrip(
    color: number,
    strength: number,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
  ) {
    const strip = new THREE.Mesh(
      stripes,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(strength),
        side: THREE.DoubleSide,
      }),
    );
    strip.position.set(x, y, z);
    strip.scale.set(width, height, 1);
    strip.lookAt(0, 0.5, 0);
    reflectionStudio.add(strip);
    return strip.material;
  }
  const lightMaterials = [
    lightStrip(0xffd5a5, 5.2, -4.1, 3.8, 3.7, 1.5, 4.7),
    lightStrip(0xc69bff, 3.8, 4.4, 2.6, -2.9, 1.1, 4.9),
    lightStrip(0xffebd7, 3.8, 0.0, 5.5, 0.8, 4.1, 2.2),
  ];
  const baker = new THREE.PMREMGenerator(renderer);
  const reflections = baker.fromScene(reflectionStudio, 0.04);
  scene.environment = reflections.texture;
  scene.environmentIntensity = 0.75;
  baker.dispose();
  stripes.dispose();
  lightMaterials.forEach((material) => material.dispose());
  const camera = new THREE.OrthographicCamera(-5, 5, 2.2, -2.2, 0.1, 70);
  camera.position.set(0, 5.25, 9.8);
  camera.lookAt(0, 0.92, 0);

  const ambient = new THREE.HemisphereLight(0xead6ff, 0x503047, 1.08);
  const key = new THREE.DirectionalLight(0xffd7a4, 3.3);
  key.position.set(-4.6, 7.1, 3.55);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  key.shadow.camera.left = -7;
  key.shadow.camera.right = 7;
  key.shadow.camera.top = 5;
  key.shadow.camera.bottom = -5;
  key.shadow.camera.far = 18;
  key.shadow.normalBias = 0.026;
  key.shadow.radius = 4;
  const edge = new THREE.DirectionalLight(0xbe96ff, 1.95);
  edge.position.set(4, 3.9, -5);
  scene.add(ambient, key, edge);

  const texture = tableTexture();
  texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
  const table = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 90),
    new THREE.ShadowMaterial({ opacity: 0.35 }),
  );
  table.rotation.x = -Math.PI / 2;
  table.receiveShadow = true;
  scene.add(table);

  const matShape = new THREE.Shape();
  matShape.absellipse(0, 0, 4.55, 2.4, 0, Math.PI * 2, false, 0);
  const surround = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 0.18, 128),
    new THREE.MeshStandardMaterial({ color: 0xb48149, roughness: 0.35, metalness: 0.7 }),
  );
  surround.scale.set(4.67, 1, 2.52);
  surround.position.y = -0.105;
  scene.add(surround);

  const mat = new THREE.Mesh(
    new THREE.ShapeGeometry(matShape, 84),
    new THREE.MeshStandardMaterial({ color: 0x42172e, map: texture, roughness: 0.96 }),
  );
  mat.rotation.x = -Math.PI / 2;
  mat.position.y = 0.006;
  mat.receiveShadow = true;
  scene.add(mat);

  for (const scale of [0.94, 0.965]) {
    const points = new THREE.EllipseCurve(0, 0, 4.55 * scale, 2.4 * scale)
      .getPoints(128)
      .map(({ x, y }) => new THREE.Vector3(x, 0.014, y));
    scene.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(points),
        new THREE.LineBasicMaterial({ color: 0xdbaa64, transparent: true, opacity: 0.73 }),
      ),
    );
  }

  const ring = new THREE.RingGeometry(1.02, 1.045, 72);
  const markers = slots.map((slot) => {
    const marker = new THREE.Mesh(
      ring,
      new THREE.MeshBasicMaterial({
        color: 0xd7ac7b,
        transparent: true,
        opacity: 0.35,
      }),
    );
    marker.position.set(slotX(slot), 0.018, 0);
    marker.rotation.x = -Math.PI / 2;
    return marker;
  });
  const { cups, trails } = cupMeshes();
  const ballShape = new THREE.SphereGeometry(0.28, 36, 24);
  const ballMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xe22b4d,
    roughness: 0.19,
    clearcoat: 0.92,
  });
  const balls = slots.map((slot) => {
    const ball = new THREE.Mesh(ballShape, ballMaterial);
    ball.castShadow = true;
    ball.position.set(slotX(slot), 0.29, 0);
    return ball;
  });
  scene.add(...markers, ...cups, ...trails, ...balls);

  let current = opening;
  let rendered = false;
  function draw(frame: BoardFrame) {
    current = frame;
    for (const slot of slots) {
      const cup = cups[slot]!;
      const { x, z, lift, tilt } = frame.cups[slot]!;
      cup.position.set(x, lift, z);
      cup.rotation.z = tilt;
      const mark = frame.marks[slot];
      markers[slot]!.material.color.setHex(mark ? markColors[mark] : 0xd7ac7b);
      markers[slot]!.material.opacity = mark ? 1 : 0.35;
    }
    for (const [index, trail] of trails.entries()) {
      const pose = frame.trails?.[index];
      trail.visible = pose !== undefined;
      if (!pose) continue;
      trail.position.set(pose.x, pose.lift, pose.z);
      trail.rotation.z = pose.tilt;
      trail.material.opacity = pose.opacity;
    }
    for (const slot of slots) balls[slot]!.visible = frame.balls.includes(slot);
    renderer.render(scene, camera);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    camera.top = (5 * height) / width;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    draw(current);
    if (!rendered && !renderer.getContext().isContextLost()) {
      rendered = true;
      onReady();
    }
  }
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  return {
    draw,
    dispose() {
      observer.disconnect();
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
          geometries.add(object.geometry);
          materials.add(object.material);
        }
      });
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      texture.dispose();
      reflections.dispose();
      key.shadow.dispose();
      renderer.dispose();
    },
  };
}

export type CupScene = ReturnType<typeof createScene>;
