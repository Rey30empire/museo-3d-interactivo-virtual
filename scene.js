// ==========================================
// 🏛️ VIRTUAL GALLERY MUSEUM - Interactive 3D
// ==========================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

const CAMERA_MODES = {
  FIRST_PERSON: 'first-person',
  THIRD_PERSON: 'third-person'
};
const FIXED_STEP_MS = 1000 / 60;
const MAX_CATCHUP_STEPS = 120;

const CAMERA_HEAD = new THREE.Vector3();
const CAMERA_TARGET = new THREE.Vector3();
const CAMERA_DESIRED = new THREE.Vector3();
const CAMERA_FORWARD = new THREE.Vector3();
const CAMERA_HORIZONTAL_FORWARD = new THREE.Vector3();
const CAMERA_RIGHT = new THREE.Vector3();
const TEMP_BOX = new THREE.Box3();
const TEMP_SIZE = new THREE.Vector3();
const TEMP_CENTER = new THREE.Vector3();
const TEMP_EULER = new THREE.Euler();
const TEMP_QUATERNION = new THREE.Quaternion();

const AVATAR_TARGET_HEIGHT = 1.72;
const AVATAR_ROTATION_OFFSET = Math.PI;
const UPLOAD_NEARBY_FRAME_DISTANCE = 6;
const STORAGE_DB_NAME = 'virtual-museum-runtime';
const STORAGE_DB_VERSION = 1;
const STORAGE_STORES = {
  FRAME_ART: 'frame-art',
  PLAYER_ASSET: 'player-asset'
};
const FRAME_STORAGE_PREFIX = 'frame-';
const PLAYER_AVATAR_STORAGE_KEY = 'player-avatar';
const PLAYER_MODEL_STORAGE_KEY = `${PLAYER_AVATAR_STORAGE_KEY}-model`;
const PLAYER_ANIMATION_STORAGE_KEY = `${PLAYER_AVATAR_STORAGE_KEY}-animation`;

// --- Global State ---
const STATE = {
  player: { x: 0, y: 1.6, z: 8, rotY: 0, rotX: 0, velY: 0, onGround: true },
  keys: {},
  mouse: { dx: 0, dy: 0, locked: false },
  sensitivity: 0.003,
  moveSpeed: 0.1,
  jumpForce: 0.12,
  gravity: 0.006,
  debugMode: false,
  debugMeshes: [],
  debugLabels: [],
  sprinting: false,
  stamina: 100,
  maxStamina: 100,
  staminaDrain: 0.5,
  staminaRegen: 0.3,
  sprintMultiplier: 2.0,
  frames: [],
  doors: [],
  lights: [],
  galleryImages: [],
  otherPlayers: {},
  playerModel: null,
  mixer: null,
  walkAction: null,
  clock: null,
  isWalking: false,
  colliders: [],
  showUI: null,
  currentRoom: 'lobby',
  lastRoom: 'lobby',
  roomTransitionAlpha: 0,
  roomTransitionText: '',
  roomTransitionTimer: 0,
  cameraMode: CAMERA_MODES.FIRST_PERSON,
  thirdPersonDistance: 4.4,
  thirdPersonHeight: 1.15,
  thirdPersonShoulderOffset: 0.85,
  cameraCollisionRadius: 0.2,
  lastFrameTime: 0,
  frameAccumulatorMs: 0,
  activeFrameIndex: 0,
  avatarController: null,
  avatarName: 'Museum Guide',
  avatarSource: 'procedural',
  avatarMotion: 'idle',
  avatarTime: 0
};

// Key bindings (editable)
let KEY_BINDINGS = {
  forward: 'KeyW',
  backward: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  interact: 'KeyE',
  menu: 'Escape',
  toggleView: 'KeyV',
  toggleUpload: 'KeyU'
};

// --- Scene Setup ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x5d6786);
scene.fog = new THREE.FogExp2(0x5d6786, 0.0035);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 200);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.75;
renderer.domElement.id = 'canvas';
renderer.domElement.tabIndex = 0;
renderer.domElement.setAttribute('aria-label', 'Museum 3D Canvas');
renderer.domElement.style.position = 'fixed';
renderer.domElement.style.inset = '0';
renderer.domElement.style.width = '100%';
renderer.domElement.style.height = '100%';
renderer.domElement.style.zIndex = '0';
renderer.domElement.style.display = 'block';
const root = document.getElementById('root');
if (root) {
  root.style.position = 'fixed';
  root.style.inset = '0';
  root.style.overflow = 'hidden';
  root.appendChild(renderer.domElement);
} else {
  document.body.appendChild(renderer.domElement);
}

// --- Lighting ---
const ambientLight = new THREE.AmbientLight(0xc7d2ff, 2.2);
scene.add(ambientLight);

const hemiLight = new THREE.HemisphereLight(0xf4f7ff, 0x786554, 1.45);
scene.add(hemiLight);

const mainLight = new THREE.DirectionalLight(0xfff1d9, 2.35);
mainLight.position.set(14, 24, 18);
mainLight.castShadow = true;
mainLight.shadow.mapSize.set(2048, 2048);
mainLight.shadow.camera.near = 0.5;
mainLight.shadow.camera.far = 80;
mainLight.shadow.camera.left = -40;
mainLight.shadow.camera.right = 40;
mainLight.shadow.camera.top = 40;
mainLight.shadow.camera.bottom = -40;
scene.add(mainLight);

const fillLight = new THREE.DirectionalLight(0xb8d7ff, 1.25);
fillLight.position.set(-18, 14, -12);
scene.add(fillLight);

const galleryGlow = new THREE.PointLight(0xffe4b5, 1.8, 48, 2);
galleryGlow.position.set(0, 6, 2);
scene.add(galleryGlow);

// --- Materials ---
const MAT = {
  floor: new THREE.MeshStandardMaterial({ color: 0x5c5870, roughness: 0.34, metalness: 0.08 }),
  floorAccent: new THREE.MeshStandardMaterial({ color: 0x706186, roughness: 0.42 }),
  wall: new THREE.MeshStandardMaterial({ color: 0x676a82, roughness: 0.68 }),
  wallAccent: new THREE.MeshStandardMaterial({ color: 0x51556d, roughness: 0.58 }),
  ceiling: new THREE.MeshStandardMaterial({ color: 0x4e5468, roughness: 0.78 }),
  trim: new THREE.MeshStandardMaterial({ color: 0xc9a84c, roughness: 0.3, metalness: 0.7 }),
  frame: new THREE.MeshStandardMaterial({ color: 0xc9a84c, roughness: 0.25, metalness: 0.8 }),
  door: new THREE.MeshStandardMaterial({ color: 0x7a5d45, roughness: 0.48 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x88ccff, transparent: true, opacity: 0.15, roughness: 0.1 }),
  pedestal: new THREE.MeshStandardMaterial({ color: 0x57586b, roughness: 0.38, metalness: 0.18 }),
  bench: new THREE.MeshStandardMaterial({ color: 0x66596f, roughness: 0.46 }),
  emissiveWarm: new THREE.MeshStandardMaterial({ color: 0xffeedd, emissive: 0xffeedd, emissiveIntensity: 2 }),
  marble: new THREE.MeshStandardMaterial({ color: 0xe8e0d4, roughness: 0.2, metalness: 0.05 }),
  darkMetal: new THREE.MeshStandardMaterial({ color: 0x444a5d, roughness: 0.28, metalness: 0.88 }),
  red: new THREE.MeshStandardMaterial({ color: 0x8b2020, roughness: 0.6 }),
  carpet: new THREE.MeshStandardMaterial({ color: 0x6e4f7f, roughness: 0.88 }),
};

// --- Helper: Create Box with collider ---
function createBox(w, h, d, mat, x, y, z, collide = true, castShadow = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  scene.add(mesh);
  if (collide) {
    STATE.colliders.push({
      minX: x - w / 2, maxX: x + w / 2,
      minY: y - h / 2, maxY: y + h / 2,
      minZ: z - d / 2, maxZ: z + d / 2
    });
  }
  return mesh;
}

function createArtworkDataUrl(title, artist, palette) {
  const [bgA, bgB, accentA, accentB, textColor] = palette;
  const safeTitle = title.replace(/&/g, '&amp;');
  const safeArtist = artist.replace(/&/g, '&amp;');
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${bgA}" />
          <stop offset="100%" stop-color="${bgB}" />
        </linearGradient>
        <linearGradient id="flare" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="${accentA}" stop-opacity="0.2" />
          <stop offset="100%" stop-color="${accentB}" stop-opacity="0.85" />
        </linearGradient>
      </defs>
      <rect width="1200" height="900" fill="url(#bg)" />
      <circle cx="920" cy="220" r="200" fill="${accentB}" fill-opacity="0.26" />
      <circle cx="280" cy="320" r="170" fill="${accentA}" fill-opacity="0.34" />
      <path d="M70 730 C 250 560, 420 560, 610 720 S 980 900, 1160 650 L 1160 900 L 70 900 Z" fill="url(#flare)" />
      <rect x="130" y="110" width="460" height="210" rx="24" fill="${accentA}" fill-opacity="0.16" />
      <rect x="650" y="390" width="320" height="210" rx="26" fill="${accentB}" fill-opacity="0.22" />
      <path d="M150 560 L 390 360 L 560 520 L 720 410 L 1020 690" fill="none" stroke="${accentA}" stroke-width="22" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M170 620 L 330 700 L 490 610 L 700 760 L 980 560" fill="none" stroke="${accentB}" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" />
      <text x="110" y="780" fill="${textColor}" font-size="78" font-family="Georgia, serif" letter-spacing="6">${safeTitle}</text>
      <text x="116" y="836" fill="${textColor}" fill-opacity="0.72" font-size="28" font-family="Arial, sans-serif" letter-spacing="4">${safeArtist}</text>
    </svg>
  `;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

let storageDbPromise = null;

function getStorageDb() {
  if (!('indexedDB' in window)) return Promise.resolve(null);
  if (!storageDbPromise) {
    storageDbPromise = new Promise((resolve) => {
      const request = window.indexedDB.open(STORAGE_DB_NAME, STORAGE_DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORAGE_STORES.FRAME_ART)) {
          db.createObjectStore(STORAGE_STORES.FRAME_ART, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORAGE_STORES.PLAYER_ASSET)) {
          db.createObjectStore(STORAGE_STORES.PLAYER_ASSET, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        console.warn('IndexedDB unavailable, using session-only state.');
        resolve(null);
      };
    });
  }
  return storageDbPromise;
}

async function storageGetValue(storeName, key) {
  const db = await getStorageDb();
  if (!db) return null;
  return new Promise((resolve) => {
    const tx = db.transaction(storeName, 'readonly');
    const request = tx.objectStore(storeName).get(key);
    request.onsuccess = () => resolve(request.result?.value ?? null);
    request.onerror = () => resolve(null);
  });
}

async function storageSetValue(storeName, key, value) {
  const db = await getStorageDb();
  if (!db) return false;
  return new Promise((resolve) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put({
      key,
      value,
      updatedAt: Date.now()
    });
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => resolve(false);
  });
}

async function storageDeleteValue(storeName, key) {
  const db = await getStorageDb();
  if (!db) return false;
  return new Promise((resolve) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => resolve(false);
  });
}

function createGltfLoader() {
  const loader = new GLTFLoader();
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
  loader.setDRACOLoader(dracoLoader);
  return loader;
}

function loadGltfFromUrl(url) {
  return new Promise((resolve, reject) => {
    const loader = createGltfLoader();
    loader.load(url, resolve, undefined, reject);
  });
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(`Unable to read ${file?.name || 'file'}`));
    reader.readAsDataURL(file);
  });
}

function disposeMaterial(material) {
  if (!material) return;
  const materials = Array.isArray(material) ? material : [material];
  materials.forEach((entry) => {
    if (entry?.map) entry.map.dispose();
    if (entry?.dispose) entry.dispose();
  });
}

function getFrameStorageKey(frameIndex) {
  return `${FRAME_STORAGE_PREFIX}${frameIndex}`;
}

function getFrameDisplayName(frameIndex) {
  return `Frame ${String(frameIndex + 1).padStart(2, '0')}`;
}

function getNearestFrameIndex(maxDistance = Infinity) {
  let nearestIndex = null;
  let bestDistance = maxDistance;
  STATE.frames.forEach((frame, idx) => {
    const dx = STATE.player.x - frame.position.x;
    const dz = STATE.player.z - frame.position.z;
    const distance = Math.sqrt(dx * dx + dz * dz);
    if (distance < bestDistance) {
      bestDistance = distance;
      nearestIndex = idx;
    }
  });
  return nearestIndex;
}

function syncFrameUploadUI() {
  const selector = document.getElementById('frame-select');
  const meta = document.getElementById('upload-frame-meta');
  const status = document.getElementById('upload-storage-status');
  const frame = STATE.frames[STATE.activeFrameIndex];
  if (selector) selector.value = String(STATE.activeFrameIndex);
  if (meta) {
    const room = frame?.room ? ` · ${String(frame.room).toUpperCase()}` : '';
    meta.textContent = `Cuadro activo: ${getFrameDisplayName(STATE.activeFrameIndex)}${room}`;
  }
  if (status) {
    status.textContent = frame?.imageUrl
      ? 'Estado: imagen cargada y guardada localmente'
      : 'Estado: usando arte por defecto';
  }
}

function setActiveFrameIndex(frameIndex, syncUI = true) {
  if (typeof frameIndex !== 'number' || frameIndex < 0 || frameIndex >= STATE.frames.length) return;
  STATE.activeFrameIndex = frameIndex;
  if (syncUI) syncFrameUploadUI();
}

async function restoreSavedFrameArt() {
  for (let idx = 0; idx < STATE.frames.length; idx++) {
    const saved = await storageGetValue(STORAGE_STORES.FRAME_ART, getFrameStorageKey(idx));
    if (saved?.url) {
      await loadImageToFrame(idx, saved.url, { persist: false, metadata: saved, silent: true });
    }
  }
  syncFrameUploadUI();
}

function inferClipMotion(clipName = '') {
  const value = clipName.toLowerCase();
  if (/(idle|stand|breath|rest|pose)/.test(value)) return 'idle';
  if (/(run|sprint|jog|fast)/.test(value)) return 'run';
  if (/(walk|locom|move|forward|strafe)/.test(value)) return 'walk';
  return null;
}

function getAvatarRootObject() {
  return STATE.avatarController?.visualRoot || STATE.playerModel || null;
}

function createBoneTarget(entry, x = 0, y = 0, z = 0) {
  if (!entry?.bone) return;
  TEMP_EULER.set(x, y, z);
  TEMP_QUATERNION.setFromEuler(TEMP_EULER);
  entry.bone.quaternion.copy(entry.restQuaternion).multiply(TEMP_QUATERNION);
}

function findNamedBone(bones, patterns) {
  return bones.find((bone) => patterns.some((pattern) => pattern.test(bone.name)));
}

function buildProceduralRig(root) {
  if (!root) return null;

  if (root.leftLeg && root.rightLeg && root.leftArm && root.rightArm) {
    return {
      kind: 'mesh',
      leftLeg: root.leftLeg,
      rightLeg: root.rightLeg,
      leftArm: root.leftArm,
      rightArm: root.rightArm,
      rest: {
        leftLeg: root.leftLeg.rotation.clone(),
        rightLeg: root.rightLeg.rotation.clone(),
        leftArm: root.leftArm.rotation.clone(),
        rightArm: root.rightArm.rotation.clone()
      }
    };
  }

  const bones = [];
  root.traverse((node) => {
    if (node.isBone) bones.push(node);
  });

  if (bones.length === 0) return null;

  const rig = {
    kind: 'bones',
    leftLeg: findNamedBone(bones, [/left.*(upleg|leg|thigh)/i, /(upleg_l|leg_l|thigh_l)/i, /mixamorigleftupleg/i]),
    rightLeg: findNamedBone(bones, [/right.*(upleg|leg|thigh)/i, /(upleg_r|leg_r|thigh_r)/i, /mixamorigrightupleg/i]),
    leftArm: findNamedBone(bones, [/left.*(upperarm|arm|shoulder)/i, /(arm_l|upperarm_l|shoulder_l)/i, /mixamorigleftarm/i]),
    rightArm: findNamedBone(bones, [/right.*(upperarm|arm|shoulder)/i, /(arm_r|upperarm_r|shoulder_r)/i, /mixamorigrightarm/i]),
    spine: findNamedBone(bones, [/(spine|chest|hips)/i]),
    head: findNamedBone(bones, [/(head|neck)/i])
  };

  const hasCoreRig = rig.leftLeg && rig.rightLeg && rig.leftArm && rig.rightArm;
  if (!hasCoreRig) return null;

  Object.keys(rig).forEach((key) => {
    if (rig[key]?.isBone) {
      rig[key] = {
        bone: rig[key],
        restQuaternion: rig[key].quaternion.clone()
      };
    }
  });

  return rig;
}

function animateProceduralRig(rig, motion, deltaSeconds) {
  if (!rig) return;
  const movementBlend = motion === 'idle' ? 0 : 1;
  const runBlend = motion === 'run' ? 1 : 0;
  const cycleSpeed = 6 + runBlend * 3;
  const stride = 0.55 + runBlend * 0.25;
  STATE.avatarTime += deltaSeconds;
  const swing = Math.sin(STATE.avatarTime * cycleSpeed) * stride * movementBlend;
  const counterSwing = Math.sin(STATE.avatarTime * cycleSpeed + Math.PI / 2) * 0.08 * movementBlend;

  if (rig.kind === 'mesh') {
    const ease = 0.2;
    const legSwing = swing * 0.6;
    const armSwing = swing * 0.35;
    rig.leftLeg.rotation.x += ((rig.rest.leftLeg.x + legSwing) - rig.leftLeg.rotation.x) * ease;
    rig.rightLeg.rotation.x += ((rig.rest.rightLeg.x - legSwing) - rig.rightLeg.rotation.x) * ease;
    rig.leftArm.rotation.x += ((rig.rest.leftArm.x - armSwing) - rig.leftArm.rotation.x) * ease;
    rig.rightArm.rotation.x += ((rig.rest.rightArm.x + armSwing) - rig.rightArm.rotation.x) * ease;
    return;
  }

  createBoneTarget(rig.leftLeg, swing * 0.55, 0, 0);
  createBoneTarget(rig.rightLeg, -swing * 0.55, 0, 0);
  createBoneTarget(rig.leftArm, -swing * 0.35, 0, counterSwing);
  createBoneTarget(rig.rightArm, swing * 0.35, 0, -counterSwing);
  if (rig.spine) createBoneTarget(rig.spine, counterSwing * 0.4, 0, 0);
  if (rig.head) createBoneTarget(rig.head, -counterSwing * 0.25, 0, 0);
}

function configureAvatarVisualRoot(root) {
  const anchor = new THREE.Group();
  anchor.name = 'player-avatar-anchor';
  anchor.add(root);

  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.updateMatrixWorld(true);

  TEMP_BOX.setFromObject(root);
  TEMP_BOX.getSize(TEMP_SIZE);
  const height = Math.max(TEMP_SIZE.y, 0.001);
  const scaleFactor = AVATAR_TARGET_HEIGHT / height;
  root.scale.multiplyScalar(scaleFactor);
  root.updateMatrixWorld(true);

  TEMP_BOX.setFromObject(root);
  TEMP_BOX.getCenter(TEMP_CENTER);
  root.position.x -= TEMP_CENTER.x;
  root.position.z -= TEMP_CENTER.z;
  root.position.y -= TEMP_BOX.min.y;
  root.updateMatrixWorld(true);

  anchor.userData.visualRoot = root;
  return anchor;
}

function syncAvatarStatusUI() {
  const avatarStatus = document.getElementById('avatar-status');
  const avatarAnimStatus = document.getElementById('avatar-animation-status');
  const controller = STATE.avatarController;
  const clipNames = controller?.clipNames?.length ? controller.clipNames.join(', ') : 'sin clips';
  if (avatarStatus) {
    avatarStatus.textContent = `${STATE.avatarName} · ${STATE.avatarSource}`;
  }
  if (avatarAnimStatus) {
    avatarAnimStatus.textContent = `Animacion: ${STATE.avatarMotion} · ${clipNames}`;
  }
}

function clearCurrentPlayerModel() {
  if (STATE.avatarController?.mixer) {
    STATE.avatarController.mixer.stopAllAction();
    STATE.avatarController.mixer.uncacheRoot(STATE.avatarController.root);
  }
  if (STATE.playerModel?.parent) {
    STATE.playerModel.parent.remove(STATE.playerModel);
  }
  STATE.playerModel = null;
  STATE.mixer = null;
  STATE.walkAction = null;
  STATE.clock = null;
  STATE.isWalking = false;
  STATE.avatarController = null;
  STATE.avatarMotion = 'idle';
}

function registerAvatarAnimations(controller, animations = []) {
  if (!animations.length) return;
  if (!controller.mixer) {
    controller.mixer = new THREE.AnimationMixer(controller.root);
  }

  animations.forEach((clip, index) => {
    const motion = inferClipMotion(clip.name)
      || (!controller.actions.walk && animations.length === 1 ? 'walk' : null)
      || (!controller.actions.idle ? 'idle' : null)
      || (!controller.actions.walk ? 'walk' : null)
      || (!controller.actions.run ? 'run' : null);

    if (!motion || controller.actions[motion]) return;
    const action = controller.mixer.clipAction(clip, controller.root);
    action.enabled = true;
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.clampWhenFinished = false;
    controller.actions[motion] = action;
    controller.clipNames.push(`${motion}:${clip.name || `clip-${index + 1}`}`);
  });
}

function setAvatarMotion(motion) {
  const controller = STATE.avatarController;
  STATE.avatarMotion = motion;
  if (!controller) {
    syncAvatarStatusUI();
    return;
  }

  const nextAction = motion === 'idle'
    ? controller.actions.idle || null
    : motion === 'run'
      ? controller.actions.run || controller.actions.walk || null
      : controller.actions.walk || controller.actions.run || null;

  if (nextAction) {
    if (controller.activeAction !== nextAction) {
      if (controller.activeAction) controller.activeAction.fadeOut(0.18);
      nextAction.reset();
      nextAction.fadeIn(0.18);
      nextAction.play();
      controller.activeAction = nextAction;
    }
    nextAction.setEffectiveTimeScale(motion === 'run' ? 1.18 : 1);
    nextAction.setEffectiveWeight(1);
  } else if (controller.activeAction) {
    controller.activeAction.fadeOut(0.15);
    controller.activeAction = null;
  }

  syncAvatarStatusUI();
}

function applyAvatarGltf(gltf, options = {}) {
  clearCurrentPlayerModel();

  const sourceScene = gltf.scene || gltf.scenes?.[0];
  const visualRoot = configureAvatarVisualRoot(sourceScene);
  visualRoot.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      if (child.material?.map) child.material.map.colorSpace = THREE.SRGBColorSpace;
    }
  });

  scene.add(visualRoot);

  const controller = {
    root: visualRoot,
    visualRoot: sourceScene,
    mixer: null,
    actions: {},
    activeAction: null,
    proceduralRig: buildProceduralRig(sourceScene),
    clipNames: [],
    hasSkeleton: false
  };

  sourceScene.traverse((child) => {
    if (child.isSkinnedMesh || child.isBone) {
      controller.hasSkeleton = true;
    }
  });

  registerAvatarAnimations(controller, gltf.animations || []);

  STATE.playerModel = visualRoot;
  STATE.avatarController = controller;
  STATE.avatarName = options.name || 'Custom Avatar';
  STATE.avatarSource = options.source || (controller.hasSkeleton ? 'rigged' : 'custom');
  STATE.playerModel.visible = STATE.cameraMode === CAMERA_MODES.THIRD_PERSON;
  setAvatarMotion('idle');
}

function createProceduralCharacter() {
  clearCurrentPlayerModel();

  const charGroup = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.25, 0.6, 8, 16),
    new THREE.MeshStandardMaterial({ color: 0x3355aa, roughness: 0.6 })
  );
  body.position.y = 1.0;
  body.castShadow = true;
  charGroup.add(body);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 16, 16),
    new THREE.MeshStandardMaterial({ color: 0xffcc99, roughness: 0.5 })
  );
  head.position.y = 1.6;
  head.castShadow = true;
  charGroup.add(head);

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x222222 });
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), eyeMat);
  leftEye.position.set(-0.07, 1.63, 0.17);
  charGroup.add(leftEye);
  const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), eyeMat);
  rightEye.position.set(0.07, 1.63, 0.17);
  charGroup.add(rightEye);

  const armMat = new THREE.MeshStandardMaterial({ color: 0x3355aa, roughness: 0.6 });
  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.5, 4, 8), armMat);
  leftArm.position.set(-0.35, 1.0, 0);
  charGroup.add(leftArm);
  const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.5, 4, 8), armMat);
  rightArm.position.set(0.35, 1.0, 0);
  charGroup.add(rightArm);

  const legMat = new THREE.MeshStandardMaterial({ color: 0x2a2a4a, roughness: 0.6 });
  const leftLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.5, 4, 8), legMat);
  leftLeg.position.set(-0.12, 0.35, 0);
  charGroup.add(leftLeg);
  const rightLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.5, 4, 8), legMat);
  rightLeg.position.set(0.12, 0.35, 0);
  charGroup.add(rightLeg);

  charGroup.leftArm = leftArm;
  charGroup.rightArm = rightArm;
  charGroup.leftLeg = leftLeg;
  charGroup.rightLeg = rightLeg;

  scene.add(charGroup);
  STATE.playerModel = charGroup;
  STATE.avatarController = {
    root: charGroup,
    visualRoot: charGroup,
    mixer: null,
    actions: {},
    activeAction: null,
    proceduralRig: buildProceduralRig(charGroup),
    clipNames: [],
    hasSkeleton: false
  };
  STATE.avatarName = 'Museum Guide';
  STATE.avatarSource = 'procedural';
  STATE.playerModel.visible = STATE.cameraMode === CAMERA_MODES.THIRD_PERSON;
  setAvatarMotion('idle');
}

async function loadImageToFrame(frameIndex, url, options = {}) {
  if (frameIndex >= STATE.frames.length) return false;
  const {
    persist = false,
    metadata = {},
    silent = false
  } = options;

  const frame = STATE.frames[frameIndex];
  const loader = new THREE.TextureLoader();
  loader.crossOrigin = 'anonymous';

  return new Promise((resolve) => {
    loader.load(url, async (texture) => {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy?.() || 1, 8);

      const previousMaterial = frame.canvas.material;
      frame.canvas.material = new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.35,
        metalness: 0.04
      });
      disposeMaterial(previousMaterial);

      frame.imageUrl = url;
      STATE.galleryImages[frameIndex] = {
        url,
        ...metadata
      };
      setActiveFrameIndex(frameIndex);

      if (persist) {
        await storageSetValue(STORAGE_STORES.FRAME_ART, getFrameStorageKey(frameIndex), {
          url,
          name: metadata.name || getFrameDisplayName(frameIndex),
          source: metadata.source || 'upload'
        });
      }

      if (!silent) syncFrameUploadUI();
      resolve(true);
    }, undefined, () => {
      const previousMaterial = frame.canvas.material;
      frame.canvas.material = new THREE.MeshStandardMaterial({ color: 0x553366, roughness: 0.5 });
      disposeMaterial(previousMaterial);
      if (!silent) showNotification('⚠️ No se pudo cargar esa imagen');
      resolve(false);
    });
  });
}

async function clearFrameImage(frameIndex) {
  await storageDeleteValue(STORAGE_STORES.FRAME_ART, getFrameStorageKey(frameIndex));
  const frame = STATE.frames[frameIndex];
  if (!frame) return;
  frame.imageUrl = null;
  STATE.galleryImages[frameIndex] = null;
  disposeMaterial(frame.canvas.material);
  frame.canvas.material = new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.5 });
  syncFrameUploadUI();
}

async function applyAvatarFromDataUrl(dataUrl, options = {}) {
  const gltf = await loadGltfFromUrl(dataUrl);
  applyAvatarGltf(gltf, options);

  if (options.persist !== false) {
    await storageSetValue(STORAGE_STORES.PLAYER_ASSET, PLAYER_MODEL_STORAGE_KEY, {
      dataUrl,
      name: options.name || 'Custom Avatar'
    });
  }
}

async function applyAvatarAnimationFromDataUrl(dataUrl, options = {}) {
  const controller = STATE.avatarController;
  if (!controller) throw new Error('Avatar not ready');

  const gltf = await loadGltfFromUrl(dataUrl);
  const animations = gltf.animations || [];
  if (!animations.length) {
    throw new Error('Animation file does not contain clips');
  }

  registerAvatarAnimations(controller, animations);
  setAvatarMotion(STATE.avatarMotion);

  if (options.persist !== false) {
    await storageSetValue(STORAGE_STORES.PLAYER_ASSET, PLAYER_ANIMATION_STORAGE_KEY, {
      dataUrl,
      name: options.name || 'Avatar Animation'
    });
  }
}

async function resetAvatarToDefault() {
  await storageDeleteValue(STORAGE_STORES.PLAYER_ASSET, PLAYER_MODEL_STORAGE_KEY);
  await storageDeleteValue(STORAGE_STORES.PLAYER_ASSET, PLAYER_ANIMATION_STORAGE_KEY);
  createProceduralCharacter();
  showNotification('✅ Avatar restaurado al guia por defecto');
}

async function restorePlayerAvatar() {
  const storedModel = await storageGetValue(STORAGE_STORES.PLAYER_ASSET, PLAYER_MODEL_STORAGE_KEY);
  const storedAnimation = await storageGetValue(STORAGE_STORES.PLAYER_ASSET, PLAYER_ANIMATION_STORAGE_KEY);

  try {
    if (storedModel?.dataUrl) {
      await applyAvatarFromDataUrl(storedModel.dataUrl, {
        name: storedModel.name || 'Saved Avatar',
        source: 'saved rig',
        persist: false
      });
    } else {
      const bundledModel = window.UPLOADED_3D_MODELS?.find((model) => model.name?.toLowerCase().includes('lightning'));
      if (bundledModel?.dataUrl) {
        await applyAvatarFromDataUrl(bundledModel.dataUrl, {
          name: bundledModel.name || 'Bundled Avatar',
          source: 'bundled',
          persist: false
        });
      }
    }

    if (storedAnimation?.dataUrl && STATE.avatarController) {
      await applyAvatarAnimationFromDataUrl(storedAnimation.dataUrl, {
        name: storedAnimation.name || 'Saved Animation',
        persist: false
      });
    }
  } catch (error) {
    console.warn('Failed to restore custom avatar, falling back to procedural guide.', error);
    createProceduralCharacter();
  }

  syncAvatarStatusUI();
}

// --- Build Museum ---
function buildMuseum() {
  // ===== MAIN LOBBY =====
  // Floor
  const lobbyFloor = new THREE.Mesh(new THREE.PlaneGeometry(30, 40), MAT.floor);
  lobbyFloor.rotation.x = -Math.PI / 2;
  lobbyFloor.position.set(0, 0, 0);
  lobbyFloor.receiveShadow = true;
  scene.add(lobbyFloor);

  // Floor pattern - central carpet
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(6, 20), MAT.carpet);
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(0, 0.01, 0);
  carpet.receiveShadow = true;
  scene.add(carpet);

  // Ceiling
  createBox(30, 0.3, 40, MAT.ceiling, 0, 5.15, 0, false, false);

  // --- Lobby Walls ---
  // Back wall
  createBox(30, 5, 0.4, MAT.wall, 0, 2.5, -20);
  // Front wall (with entrance gap)
  createBox(11, 5, 0.4, MAT.wall, -9.5, 2.5, 20);
  createBox(11, 5, 0.4, MAT.wall, 9.5, 2.5, 20);
  createBox(8, 2, 0.4, MAT.wall, 0, 4, 20);
  // Left wall
  createBox(0.4, 5, 40, MAT.wall, -15, 2.5, 0);
  // Right wall
  createBox(0.4, 5, 40, MAT.wall, 15, 2.5, 0);

  // --- Gold trim along walls ---
  createBox(30, 0.1, 0.5, MAT.trim, 0, 0.05, -19.8, false, false);
  createBox(30, 0.1, 0.5, MAT.trim, 0, 0.05, 19.8, false, false);
  createBox(0.5, 0.1, 40, MAT.trim, -14.8, 0.05, 0, false, false);
  createBox(0.5, 0.1, 40, MAT.trim, 14.8, 0.05, 0, false, false);

  // Upper trim
  createBox(30, 0.15, 0.3, MAT.trim, 0, 4.5, -19.85, false, false);
  createBox(0.3, 0.15, 40, MAT.trim, -14.85, 4.5, 0, false, false);
  createBox(0.3, 0.15, 40, MAT.trim, 14.85, 4.5, 0, false, false);

  // --- Interior partition walls (creating rooms) ---
  // Left gallery wall
  createBox(0.3, 5, 16, MAT.wallAccent, -7, 2.5, -10);
  // Gap/door
  createBox(0.3, 5, 10, MAT.wallAccent, -7, 2.5, 5);

  // Right gallery wall
  createBox(0.3, 5, 16, MAT.wallAccent, 7, 2.5, -10);
  createBox(0.3, 5, 10, MAT.wallAccent, 7, 2.5, 5);

  // --- Cross wall at back (VIP gallery) ---
  createBox(5.5, 5, 0.3, MAT.wallAccent, -10.25, 2.5, -10);
  createBox(5.5, 5, 0.3, MAT.wallAccent, 10.25, 2.5, -10);
  createBox(4, 2, 0.3, MAT.wallAccent, 0, 4, -10);

  // ===== GALLERY FRAMES =====
  createGalleryFrames();

  // ===== DOORS =====
  createDoors();

  // ===== LIGHTING FIXTURES =====
  createLightingFixtures();

  // ===== FURNITURE =====
  createFurniture();

  // ===== PEDESTALS & SCULPTURES =====
  createPedestals();

  // ===== WINDOWS =====
  createWindows();
}

// --- Gallery Frames ---
function createGalleryFrames() {
  const framePositions = [
    // Left Gallery - Left Wall
    { x: -14.7, y: 2.5, z: -14, ry: Math.PI / 2, room: 'left', id: 0 },
    { x: -14.7, y: 2.5, z: -8, ry: Math.PI / 2, room: 'left', id: 1 },
    { x: -14.7, y: 2.5, z: -2, ry: Math.PI / 2, room: 'left', id: 2 },
    // Left Gallery - Right Wall (partition)
    { x: -7.3, y: 2.5, z: -14, ry: -Math.PI / 2, room: 'left', id: 3 },
    { x: -7.3, y: 2.5, z: -8, ry: -Math.PI / 2, room: 'left', id: 4 },
    // Right Gallery - Right Wall
    { x: 14.7, y: 2.5, z: -14, ry: -Math.PI / 2, room: 'right', id: 5 },
    { x: 14.7, y: 2.5, z: -8, ry: -Math.PI / 2, room: 'right', id: 6 },
    { x: 14.7, y: 2.5, z: -2, ry: -Math.PI / 2, room: 'right', id: 7 },
    // Right Gallery - Left Wall (partition)
    { x: 7.3, y: 2.5, z: -14, ry: Math.PI / 2, room: 'right', id: 8 },
    { x: 7.3, y: 2.5, z: -8, ry: Math.PI / 2, room: 'right', id: 9 },
    // Back wall frames
    { x: -10, y: 2.5, z: -19.6, ry: 0, room: 'back', id: 10 },
    { x: -4, y: 2.5, z: -19.6, ry: 0, room: 'back', id: 11 },
    { x: 4, y: 2.5, z: -19.6, ry: 0, room: 'back', id: 12 },
    { x: 10, y: 2.5, z: -19.6, ry: 0, room: 'back', id: 13 },
    // VIP Back gallery
    { x: -3, y: 2.5, z: -10.3, ry: Math.PI, room: 'vip', id: 14 },
    { x: 3, y: 2.5, z: -10.3, ry: Math.PI, room: 'vip', id: 15 },
    // Lobby center wall frames
    { x: -7.3, y: 2.5, z: 3, ry: -Math.PI / 2, room: 'lobby', id: 16 },
    { x: 7.3, y: 2.5, z: 3, ry: Math.PI / 2, room: 'lobby', id: 17 },
  ];

  const defaultImages = [
    createArtworkDataUrl('Nocturne Hall', 'Museo Virtual', ['#100f2f', '#31265f', '#c9a84c', '#f2d49c', '#f5ead1']),
    createArtworkDataUrl('Golden Trace', 'Digital Atelier', ['#111827', '#372f63', '#71d4ff', '#f2c879', '#f9f7f0']),
    createArtworkDataUrl('Echoes West', 'Curated Light', ['#171428', '#4f2d58', '#6be3c1', '#f08a5d', '#fff1dd']),
    createArtworkDataUrl('Velvet Current', 'Studio Norte', ['#0f172a', '#47215f', '#f472b6', '#fde68a', '#fff7ed']),
    createArtworkDataUrl('Silent Lobby', 'House Collection', ['#16161f', '#29405f', '#7dd3fc', '#f59e0b', '#fdf4e7']),
    createArtworkDataUrl('North Passage', 'Museo Virtual', ['#1b1030', '#473b7b', '#34d399', '#fca5a5', '#f8fafc']),
    createArtworkDataUrl('East Bloom', 'House Collection', ['#201124', '#5b3256', '#f9a8d4', '#93c5fd', '#fff7ed']),
    createArtworkDataUrl('Afterlight', 'Digital Atelier', ['#0b132b', '#3a506b', '#5bc0be', '#ffd166', '#f8fafc']),
  ];

  framePositions.forEach((fp, idx) => {
    const group = new THREE.Group();
    group.position.set(fp.x, fp.y, fp.z);
    group.rotation.y = fp.ry;

    // Frame border
    const frameW = 2.4, frameH = 1.8, frameD = 0.12, border = 0.12;

    // Back panel
    const backPanel = new THREE.Mesh(
      new THREE.BoxGeometry(frameW, frameH, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x111111 })
    );
    backPanel.position.z = 0.01;
    group.add(backPanel);

    // Image canvas
    const canvasW = frameW - border * 2;
    const canvasH = frameH - border * 2;
    const canvasMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(canvasW, canvasH),
      new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.5 })
    );
    canvasMesh.position.z = 0.03;
    group.add(canvasMesh);

    // Frame pieces (top, bottom, left, right)
    const frameMat = MAT.frame.clone();
    // Top
    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(frameW, border, frameD), frameMat);
    frameTop.position.set(0, frameH / 2 - border / 2, 0);
    group.add(frameTop);
    // Bottom
    const frameBottom = new THREE.Mesh(new THREE.BoxGeometry(frameW, border, frameD), frameMat);
    frameBottom.position.set(0, -frameH / 2 + border / 2, 0);
    group.add(frameBottom);
    // Left
    const frameLeft = new THREE.Mesh(new THREE.BoxGeometry(border, frameH, frameD), frameMat);
    frameLeft.position.set(-frameW / 2 + border / 2, 0, 0);
    group.add(frameLeft);
    // Right
    const frameRight = new THREE.Mesh(new THREE.BoxGeometry(border, frameH, frameD), frameMat);
    frameRight.position.set(frameW / 2 - border / 2, 0, 0);
    group.add(frameRight);

    // Spot light for frame
    const spotLight = new THREE.SpotLight(0xfff7df, 5.8, 10, Math.PI / 4.5, 0.38);
    spotLight.position.set(0, 1.5, 1);
    spotLight.target = canvasMesh;
    group.add(spotLight);

    // Light fixture above frame
    const fixtureGeo = new THREE.CylinderGeometry(0.08, 0.12, 0.15, 8);
    const fixture = new THREE.Mesh(fixtureGeo, MAT.darkMetal);
    fixture.position.set(0, 1.2, 0.2);
    fixture.rotation.x = -Math.PI / 4;
    group.add(fixture);

    scene.add(group);

    // Label
    const labelDiv = document.createElement('div');
    labelDiv.className = 'frame-label';
    labelDiv.textContent = `Frame ${String(idx + 1).padStart(2, '0')}`;
    labelDiv.style.cssText = 'position:absolute;color:#c9a84c;font-size:10px;font-family:Georgia,serif;letter-spacing:2px;pointer-events:none;display:none;text-transform:uppercase;';
    document.body.appendChild(labelDiv);

    STATE.frames.push({
      id: fp.id,
      group,
      canvas: canvasMesh,
      position: fp,
      imageUrl: null,
      label: labelDiv,
      room: fp.room
    });

    // Load default image for some frames
    if (idx < defaultImages.length) {
      loadImageToFrame(idx, defaultImages[idx]);
    }
  });

  loadImageToFrame(9, defaultImages[1]);
  loadImageToFrame(10, defaultImages[4]);
  loadImageToFrame(14, defaultImages[6]);
}

// --- Doors ---
function createDoors() {
  const doorPositions = [
    // Left gallery door
    { x: -7, y: 1.5, z: -2, ry: 0, axis: 'left' },
    // Right gallery door
    { x: 7, y: 1.5, z: -2, ry: 0, axis: 'right' },
    // VIP door
    { x: 0, y: 1.5, z: -10, ry: 0, axis: 'center' },
  ];

  doorPositions.forEach((dp, i) => {
    const doorGroup = new THREE.Group();
    doorGroup.position.set(dp.x, 0, dp.z);

    const doorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 3, 0.12),
      MAT.door.clone()
    );
    doorMesh.position.set(0.9, 1.5, 0);
    doorMesh.castShadow = true;
    doorGroup.add(doorMesh);

    // Door handle
    const handle = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 8, 8),
      MAT.trim
    );
    handle.position.set(1.5, 1.5, 0.1);
    doorGroup.add(handle);

    // Door frame trim
    const trimLeft = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.2, 0.2), MAT.trim);
    trimLeft.position.set(0, 1.5, 0);
    doorGroup.add(trimLeft);
    const trimRight = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.2, 0.2), MAT.trim);
    trimRight.position.set(1.8, 1.5, 0);
    doorGroup.add(trimRight);
    const trimTop = new THREE.Mesh(new THREE.BoxGeometry(2, 0.1, 0.2), MAT.trim);
    trimTop.position.set(0.9, 3.1, 0);
    doorGroup.add(trimTop);

    scene.add(doorGroup);

    STATE.doors.push({
      group: doorGroup,
      mesh: doorMesh,
      open: false,
      angle: 0,
      targetAngle: 0,
      position: dp
    });
  });
}

// --- Lighting Fixtures ---
function createLightingFixtures() {
  const lightPositions = [
    { x: 0, z: 0 }, { x: 0, z: -8 }, { x: 0, z: 8 },
    { x: -10, z: -5 }, { x: 10, z: -5 },
    { x: -10, z: 5 }, { x: 10, z: 5 },
    { x: 0, z: -15 },
  ];

  lightPositions.forEach((lp, i) => {
    // Ceiling light fixture
    const fixtureGroup = new THREE.Group();
    fixtureGroup.position.set(lp.x, 4.9, lp.z);

    // Base plate
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 16), MAT.darkMetal);
    fixtureGroup.add(plate);

    // Rod
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 8), MAT.darkMetal);
    rod.position.y = -0.25;
    fixtureGroup.add(rod);

    // Light bulb
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), MAT.emissiveWarm);
    bulb.position.y = -0.55;
    fixtureGroup.add(bulb);

    // Shade
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.35, 0.25, 16, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x222233, side: THREE.DoubleSide })
    );
    shade.position.y = -0.45;
    fixtureGroup.add(shade);

    scene.add(fixtureGroup);

    // Point light
    const pointLight = new THREE.PointLight(0xfff0de, 4.8, 24);
    pointLight.position.set(lp.x, 4.3, lp.z);
    pointLight.castShadow = i < 4;
    scene.add(pointLight);

    STATE.lights.push({
      group: fixtureGroup,
      light: pointLight,
      on: true,
      position: lp,
      bulb: bulb
    });
  });
}

// --- Furniture ---
function createFurniture() {
  // Benches in lobby
  const benchPositions = [
    { x: -3, z: 5 }, { x: 3, z: 5 },
    { x: -3, z: -5 }, { x: 3, z: -5 },
  ];
  benchPositions.forEach(bp => {
    const benchGroup = new THREE.Group();
    // Seat
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2, 0.12, 0.7), MAT.bench);
    seat.position.y = 0.55;
    seat.castShadow = true;
    benchGroup.add(seat);
    // Legs
    for (let lx of [-0.8, 0.8]) {
      for (let lz of [-0.25, 0.25]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.08), MAT.darkMetal);
        leg.position.set(lx, 0.25, lz);
        benchGroup.add(leg);
      }
    }
    benchGroup.position.set(bp.x, 0, bp.z);
    scene.add(benchGroup);
    // Tight collider matching actual bench size
    STATE.colliders.push({
      minX: bp.x - 1.0, maxX: bp.x + 1.0,
      minY: 0, maxY: 0.65,
      minZ: bp.z - 0.35, maxZ: bp.z + 0.35
    });
  });

  // Info desk
  const deskGroup = new THREE.Group();
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(3, 0.15, 1.2), MAT.marble);
  deskTop.position.y = 1.1;
  deskTop.castShadow = true;
  deskGroup.add(deskTop);
  const deskFront = new THREE.Mesh(new THREE.BoxGeometry(3, 1.1, 0.1), MAT.wallAccent);
  deskFront.position.set(0, 0.55, 0.55);
  deskGroup.add(deskFront);
  const deskBack = new THREE.Mesh(new THREE.BoxGeometry(3, 0.8, 0.1), MAT.wallAccent);
  deskBack.position.set(0, 0.4, -0.55);
  deskGroup.add(deskBack);
  deskGroup.position.set(0, 0, 14);
  scene.add(deskGroup);
  // Tight collider matching actual desk size
  STATE.colliders.push({
    minX: -1.5, maxX: 1.5,
    minY: 0, maxY: 1.15,
    minZ: 13.45, maxZ: 14.55
  });
}

// --- Pedestals ---
function createPedestals() {
  const pedPositions = [
    { x: -10, z: 0 }, { x: 10, z: 0 },
    { x: 0, z: -15 },
  ];
  pedPositions.forEach((pp, i) => {
    const pedGroup = new THREE.Group();
    // Base
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.2, 0.8), MAT.pedestal);
    base.position.y = 0.6;
    base.castShadow = true;
    pedGroup.add(base);
    // Top plate
    const topPlate = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.9), MAT.marble);
    topPlate.position.y = 1.22;
    pedGroup.add(topPlate);
    // Name each pedestal uniquely
    pedGroup.name = 'pedestal_' + i;

    // Abstract sculpture on top
    const sculptGroup = new THREE.Group();
    sculptGroup.position.y = 1.3;

    if (i === 0) {
      // Twisted torus
      const torus = new THREE.Mesh(new THREE.TorusKnotGeometry(0.25, 0.06, 64, 8), MAT.trim);
      torus.castShadow = true;
      sculptGroup.add(torus);
    } else if (i === 1) {
      // Stacked spheres
      for (let s = 0; s < 3; s++) {
        const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.15 - s * 0.03, 16, 16), MAT.marble);
        sphere.position.y = s * 0.25;
        sphere.castShadow = true;
        sculptGroup.add(sphere);
      }
    } else {
      // Icosahedron
      const ico = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 0), MAT.trim);
      ico.castShadow = true;
      sculptGroup.add(ico);
    }

    pedGroup.add(sculptGroup);
    pedGroup.position.set(pp.x, 0, pp.z);
    scene.add(pedGroup);
    // Tight collider matching actual pedestal
    STATE.colliders.push({
      minX: pp.x - 0.45, maxX: pp.x + 0.45,
      minY: 0, maxY: 1.3,
      minZ: pp.z - 0.45, maxZ: pp.z + 0.45
    });
  });
}

// --- Windows ---
function createWindows() {
  const windowPositions = [
    { x: -14.9, y: 3, z: 10, ry: Math.PI / 2 },
    { x: -14.9, y: 3, z: 16, ry: Math.PI / 2 },
    { x: 14.9, y: 3, z: 10, ry: -Math.PI / 2 },
    { x: 14.9, y: 3, z: 16, ry: -Math.PI / 2 },
  ];
  windowPositions.forEach(wp => {
    const winGroup = new THREE.Group();
    winGroup.position.set(wp.x, wp.y, wp.z);
    winGroup.rotation.y = wp.ry;

    // Glass pane
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.5), MAT.glass);
    glass.position.z = 0.05;
    winGroup.add(glass);

    // Frame
    const frameParts = [
      { w: 2.2, h: 0.08, x: 0, y: 0.8 },
      { w: 2.2, h: 0.08, x: 0, y: -0.8 },
      { w: 0.08, h: 1.7, x: -1.05, y: 0 },
      { w: 0.08, h: 1.7, x: 1.05, y: 0 },
      { w: 0.05, h: 1.6, x: 0, y: 0 }, // center vertical
    ];
    frameParts.forEach(fp => {
      const part = new THREE.Mesh(new THREE.BoxGeometry(fp.w, fp.h, 0.06), MAT.darkMetal);
      part.position.set(fp.x, fp.y, 0);
      winGroup.add(part);
    });

    // Light coming through window
    const windowLight = new THREE.RectAreaLight(0x88bbff, 1.5, 2, 1.5);
    windowLight.position.set(0, 0, 0.2);
    winGroup.add(windowLight);

    scene.add(winGroup);
  });
}

// --- Player Model ---
function loadPlayerModel() {
  createProceduralCharacter();
  restorePlayerAvatar();
}

// --- Collision Detection ---
function checkCollision(x, y, z, radius = 0.3) {
  for (const col of STATE.colliders) {
    // Closest point on AABB to player
    const closestX = Math.max(col.minX, Math.min(x, col.maxX));
    const closestZ = Math.max(col.minZ, Math.min(z, col.maxZ));
    const distX = x - closestX;
    const distZ = z - closestZ;
    const distSq = distX * distX + distZ * distZ;
    if (distSq < radius * radius) {
      // Only collide if player height overlaps the collider vertically
      if (y < col.maxY && (y + 1.7) > col.minY) {
        return true;
      }
    }
  }
  // Museum bounds (outer walls)
  if (x < -14.4 || x > 14.4 || z < -19.4 || z > 19.4) return true;
  return false;
}

function checkSphereCollision(x, y, z, radius = 0.2) {
  for (const col of STATE.colliders) {
    const closestX = Math.max(col.minX, Math.min(x, col.maxX));
    const closestY = Math.max(col.minY, Math.min(y, col.maxY));
    const closestZ = Math.max(col.minZ, Math.min(z, col.maxZ));
    const distX = x - closestX;
    const distY = y - closestY;
    const distZ = z - closestZ;
    if ((distX * distX + distY * distY + distZ * distZ) < radius * radius) {
      return true;
    }
  }
  if (x < -14.6 || x > 14.6 || z < -19.6 || z > 19.6) return true;
  return false;
}

function getCameraModeLabel() {
  return STATE.cameraMode === CAMERA_MODES.FIRST_PERSON ? '1ra persona' : '3ra persona';
}

function syncViewModeUI() {
  const viewBtn = document.getElementById('view-toggle-btn');
  const viewStatus = document.getElementById('view-mode-status');
  const crosshair = document.getElementById('crosshair');
  if (viewBtn) viewBtn.textContent = STATE.cameraMode === CAMERA_MODES.FIRST_PERSON ? '1RA PERSONA' : '3RA PERSONA';
  if (viewStatus) viewStatus.textContent = `Vista: ${getCameraModeLabel()}`;
  if (crosshair) crosshair.style.opacity = STATE.cameraMode === CAMERA_MODES.FIRST_PERSON ? '1' : '0';
}

function setCameraMode(mode, notify = true) {
  STATE.cameraMode = mode;
  if (STATE.playerModel) {
    STATE.playerModel.visible = mode === CAMERA_MODES.THIRD_PERSON;
  }
  syncViewModeUI();
  updateCamera();
  renderer.render(scene, camera);
  if (notify) showNotification(`👁️ Vista: ${getCameraModeLabel()}`);
}

function toggleCameraMode() {
  const nextMode = STATE.cameraMode === CAMERA_MODES.FIRST_PERSON
    ? CAMERA_MODES.THIRD_PERSON
    : CAMERA_MODES.FIRST_PERSON;
  setCameraMode(nextMode);
}

function updateCamera() {
  const p = STATE.player;
  camera.rotation.order = 'YXZ';

  if (STATE.cameraMode === CAMERA_MODES.FIRST_PERSON) {
    camera.position.set(p.x, p.y, p.z);
    camera.rotation.y = p.rotY;
    camera.rotation.x = p.rotX;
    return;
  }

  CAMERA_HEAD.set(p.x, p.y + 0.15, p.z);
  CAMERA_FORWARD.set(0, 0, -1).applyEuler(new THREE.Euler(p.rotX, p.rotY, 0, 'YXZ')).normalize();
  CAMERA_HORIZONTAL_FORWARD.set(-Math.sin(p.rotY), 0, -Math.cos(p.rotY)).normalize();
  CAMERA_RIGHT.set(Math.cos(p.rotY), 0, -Math.sin(p.rotY)).normalize();
  CAMERA_TARGET.copy(CAMERA_HEAD).addScaledVector(CAMERA_FORWARD, 5.5);
  CAMERA_TARGET.y += 0.35;

  let resolvedDistance = STATE.thirdPersonDistance;
  while (resolvedDistance > 0.75) {
    CAMERA_DESIRED.copy(CAMERA_HEAD).addScaledVector(CAMERA_HORIZONTAL_FORWARD, -resolvedDistance);
    CAMERA_DESIRED.addScaledVector(CAMERA_RIGHT, STATE.thirdPersonShoulderOffset);
    CAMERA_DESIRED.y += STATE.thirdPersonHeight;
    if (!checkSphereCollision(CAMERA_DESIRED.x, CAMERA_DESIRED.y, CAMERA_DESIRED.z, STATE.cameraCollisionRadius)) {
      break;
    }
    resolvedDistance -= 0.35;
  }

  if (resolvedDistance <= 0.75) {
    CAMERA_DESIRED.copy(CAMERA_HEAD);
    CAMERA_DESIRED.addScaledVector(CAMERA_RIGHT, STATE.thirdPersonShoulderOffset * 0.35);
    CAMERA_DESIRED.y += 0.6;
  }

  camera.position.copy(CAMERA_DESIRED);
  camera.lookAt(CAMERA_TARGET);
}

function renderGameStateToText() {
  const controller = STATE.avatarController;
  return JSON.stringify({
    coordinateSystem: 'origin=center, +x=east, +y=up, -z=forward when rotY=0',
    room: STATE.currentRoom,
    viewMode: STATE.cameraMode,
    player: {
      x: Number(STATE.player.x.toFixed(2)),
      y: Number(STATE.player.y.toFixed(2)),
      z: Number(STATE.player.z.toFixed(2)),
      rotY: Number(STATE.player.rotY.toFixed(3)),
      rotX: Number(STATE.player.rotX.toFixed(3)),
      onGround: STATE.player.onGround
    },
    camera: {
      x: Number(camera.position.x.toFixed(2)),
      y: Number(camera.position.y.toFixed(2)),
      z: Number(camera.position.z.toFixed(2))
    },
    avatarVisible: Boolean(STATE.playerModel?.visible),
    avatar: {
      name: STATE.avatarName,
      source: STATE.avatarSource,
      motion: STATE.avatarMotion,
      rigged: Boolean(controller?.hasSkeleton || controller?.proceduralRig),
      clips: controller?.clipNames || []
    },
    activeFrame: {
      index: STATE.activeFrameIndex,
      label: getFrameDisplayName(STATE.activeFrameIndex),
      hasImage: Boolean(STATE.frames[STATE.activeFrameIndex]?.imageUrl)
    },
    gallery: {
      loadedFrames: STATE.frames.filter((frame) => Boolean(frame.imageUrl)).length
    },
    movement: {
      sprinting: STATE.sprinting,
      stamina: Number(STATE.stamina.toFixed(1))
    },
    pointerLocked: STATE.mouse.locked
  });
}

// --- Input ---
function isControlKey(code) {
  return Object.values(KEY_BINDINGS).includes(code) || code === 'ShiftLeft' || code === 'ShiftRight' || code === 'Tab' || code === 'F3';
}

function handleKeyDown(e) {
  if (e.__museumHandledDown) return;
  e.__museumHandledDown = true;
  if (isControlKey(e.code)) e.preventDefault();
  STATE.keys[e.code] = true;
  if (rebindingElement) return;
  if (e.code === KEY_BINDINGS.interact) handleInteraction();
  if (e.code === 'Tab') { e.preventDefault(); toggleSettingsUI(); }
  if (e.code === 'F3') { e.preventDefault(); toggleDebugMode(); }
  if (e.code === KEY_BINDINGS.toggleView) { e.preventDefault(); toggleCameraMode(); }
  if (e.code === KEY_BINDINGS.toggleUpload) { e.preventDefault(); toggleUploadPanel(); }
}

function handleKeyUp(e) {
  if (e.__museumHandledUp) return;
  e.__museumHandledUp = true;
  if (isControlKey(e.code)) e.preventDefault();
  STATE.keys[e.code] = false;
}

window.addEventListener('keydown', handleKeyDown, true);
document.addEventListener('keydown', handleKeyDown, true);
window.addEventListener('keyup', handleKeyUp, true);
document.addEventListener('keyup', handleKeyUp, true);
window.addEventListener('blur', () => {
  STATE.keys = {};
});
document.addEventListener('mousemove', e => {
  if (STATE.mouse.locked) {
    STATE.mouse.dx += e.movementX;
    STATE.mouse.dy += e.movementY;
  }
});

function requestLock() {
  try {
    renderer.domElement.focus({ preventScroll: true });
    window.focus();
    renderer.domElement.requestPointerLock();
  } catch(e) {}
}

renderer.domElement.addEventListener('click', () => {
  renderer.domElement.focus({ preventScroll: true });
  if (!STATE.mouse.locked) requestLock();
});

document.addEventListener('click', (e) => {
  const prompt = document.getElementById('click-prompt');
  if (prompt && prompt.style.display !== 'none' && e.target.closest('#click-prompt')) {
    prompt.style.display = 'none';
    requestLock();
  }
});

document.addEventListener('pointerlockchange', () => {
  STATE.mouse.locked = !!document.pointerLockElement;
  const ch = document.getElementById('crosshair');
  const cp = document.getElementById('click-prompt');
  if (ch) ch.style.display = STATE.mouse.locked ? 'block' : 'none';
  if (cp && STATE.mouse.locked) cp.style.display = 'none';
  if (STATE.mouse.locked) {
    renderer.domElement.focus({ preventScroll: true });
    window.focus();
  }
});

document.addEventListener('pointerlockerror', () => {
  // Fallback: hide prompt and use mouse movement tracking
  const cp = document.getElementById('click-prompt');
  if (cp) cp.style.display = 'none';
  STATE.mouse.locked = true;
  document.getElementById('crosshair').style.display = 'block';
});

// Fallback mouse tracking for environments where pointer lock may not work
let lastMouseX = 0, lastMouseY = 0, mouseInited = false;
renderer.domElement.addEventListener('mousemove', (e) => {
  if (!STATE.mouse.locked && !document.pointerLockElement) {
    if (mouseInited) {
      const rect = renderer.domElement.getBoundingClientRect();
      if (e.clientX > rect.left && e.clientX < rect.right && e.clientY > rect.top && e.clientY < rect.bottom) {
        if (e.buttons === 1) { // left mouse held
          STATE.mouse.dx += (e.clientX - lastMouseX);
          STATE.mouse.dy += (e.clientY - lastMouseY);
        }
      }
    }
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    mouseInited = true;
  }
});

// --- Interaction ---
function handleInteraction() {
  const px = STATE.player.x, pz = STATE.player.z;

  // Check doors
  STATE.doors.forEach(door => {
    const dp = door.position;
    const dist = Math.sqrt((px - dp.x) ** 2 + (pz - dp.z) ** 2);
    if (dist < 3) {
      door.open = !door.open;
      door.targetAngle = door.open ? -Math.PI / 2 : 0;
    }
  });

  // Check lights
  STATE.lights.forEach(light => {
    const lp = light.position;
    const dist = Math.sqrt((px - lp.x) ** 2 + (pz - lp.z) ** 2);
    if (dist < 3) {
      light.on = !light.on;
      light.light.intensity = light.on ? 0.8 : 0;
      light.bulb.material = light.on ? MAT.emissiveWarm : new THREE.MeshStandardMaterial({ color: 0x333333 });
    }
  });

  // Check frames for detail view
  STATE.frames.forEach((frame, idx) => {
    const fp = frame.position;
    const dist = Math.sqrt((px - fp.x) ** 2 + (pz - fp.z) ** 2);
    if (dist < 3 && frame.imageUrl) {
      showFrameDetail(frame, idx);
    }
  });
}

function showFrameDetail(frame, idx) {
  setActiveFrameIndex(idx);
  const detail = document.getElementById('frame-detail');
  const img = document.getElementById('frame-detail-img');
  img.src = frame.imageUrl || '';
  document.getElementById('frame-detail-title').textContent = `Frame ${String(idx + 1).padStart(2, '0')} — ${frame.room.toUpperCase()} Gallery`;
  detail.style.display = 'flex';
  document.exitPointerLock();
}

// --- Update Loop ---
function update(frameScale = 1) {
  const p = STATE.player;
  const deltaSeconds = (FIXED_STEP_MS / 1000) * frameScale;

  // Mouse look
  if (STATE.mouse.locked) {
    p.rotY -= STATE.mouse.dx * STATE.sensitivity;
    p.rotX -= STATE.mouse.dy * STATE.sensitivity;
    p.rotX = Math.max(-Math.PI / 2.5, Math.min(Math.PI / 2.5, p.rotX));
  }
  STATE.mouse.dx = 0;
  STATE.mouse.dy = 0;

  // Movement
  let moveX = 0, moveZ = 0;
  let isMoving = false;
  if (STATE.keys[KEY_BINDINGS.forward]) { moveZ += 1; isMoving = true; }
  if (STATE.keys[KEY_BINDINGS.backward]) { moveZ -= 1; isMoving = true; }
  if (STATE.keys[KEY_BINDINGS.left]) { moveX -= 1; isMoving = true; }
  if (STATE.keys[KEY_BINDINGS.right]) { moveX += 1; isMoving = true; }

  // Sprint logic
  const wantsSprint = STATE.keys['ShiftLeft'] || STATE.keys['ShiftRight'];
  STATE.sprinting = wantsSprint && isMoving && STATE.stamina > 0;

  if (STATE.sprinting) {
    STATE.stamina = Math.max(0, STATE.stamina - STATE.staminaDrain * frameScale);
    if (STATE.stamina <= 0) STATE.sprinting = false;
  } else {
    STATE.stamina = Math.min(STATE.maxStamina, STATE.stamina + STATE.staminaRegen * frameScale);
  }

  if (moveX !== 0 || moveZ !== 0) {
    // Normalize diagonal movement
    const len = Math.sqrt(moveX * moveX + moveZ * moveZ);
    moveX /= len;
    moveZ /= len;

    const currentSpeed = STATE.moveSpeed * frameScale * (STATE.sprinting ? STATE.sprintMultiplier : 1);
    const angle = p.rotY;
    const sinA = Math.sin(angle), cosA = Math.cos(angle);
    // Standard FPS mapping: rotY=0 faces -Z, positive strafe moves to the right.
    const dx = (moveX * cosA - moveZ * sinA) * currentSpeed;
    const dz = (-moveX * sinA - moveZ * cosA) * currentSpeed;

    // Try full move first
    const newX = p.x + dx;
    const newZ = p.z + dz;
    const groundY = p.y - 1.6;

    if (!checkCollision(newX, groundY, newZ)) {
      p.x = newX;
      p.z = newZ;
    } else {
      // Slide along walls: try each axis independently
      if (!checkCollision(newX, groundY, p.z)) {
        p.x = newX;
      } else if (!checkCollision(p.x, groundY, newZ)) {
        p.z = newZ;
      }
      // If both blocked, try smaller steps for smoother sliding
      else {
        const smallDx = dx * 0.3;
        const smallDz = dz * 0.3;
        if (!checkCollision(p.x + smallDx, groundY, p.z)) p.x += smallDx;
        if (!checkCollision(p.x, groundY, p.z + smallDz)) p.z += smallDz;
      }
    }
  }

  // Jump & gravity
  if (STATE.keys[KEY_BINDINGS.jump] && p.onGround) {
    p.velY = STATE.jumpForce;
    p.onGround = false;
  }
  p.velY -= STATE.gravity * frameScale;
  p.y += p.velY * frameScale;
  if (p.y <= 1.6) {
    p.y = 1.6;
    p.velY = 0;
    p.onGround = true;
  }

  // Camera
  updateCamera();

  // Player model
  if (STATE.playerModel) {
    STATE.playerModel.position.set(p.x, p.y - 1.6, p.z);
    STATE.playerModel.rotation.y = p.rotY + AVATAR_ROTATION_OFFSET;
    STATE.playerModel.visible = STATE.cameraMode === CAMERA_MODES.THIRD_PERSON;
  }

  const desiredMotion = isMoving ? (STATE.sprinting ? 'run' : 'walk') : 'idle';
  setAvatarMotion(desiredMotion);

  if (STATE.avatarController?.mixer) {
    STATE.avatarController.mixer.update(deltaSeconds);
  }
  if (STATE.avatarController?.proceduralRig && (!STATE.avatarController.activeAction || desiredMotion === 'idle')) {
    animateProceduralRig(STATE.avatarController.proceduralRig, desiredMotion, deltaSeconds);
  }

  // Door animations
  STATE.doors.forEach(door => {
    const diff = door.targetAngle - door.angle;
    if (Math.abs(diff) > 0.01) {
      door.angle += diff * Math.min(1, 0.08 * frameScale);
      door.group.rotation.y = door.angle;
    }
  });

  // Rotate sculptures
  scene.traverse(obj => {
    if (obj.geometry && (obj.geometry.type === 'TorusKnotGeometry' || obj.geometry.type === 'IcosahedronGeometry')) {
      obj.rotation.y += 0.005 * frameScale;
      obj.rotation.x += 0.003 * frameScale;
    }
  });

  // Update frame labels
  STATE.frames.forEach(frame => {
    const fp = frame.position;
    const dist = Math.sqrt((p.x - fp.x) ** 2 + (p.z - fp.z) ** 2);
    if (dist < 4) {
      const vec = new THREE.Vector3(fp.x, fp.y + 1.2, fp.z);
      vec.project(camera);
      if (vec.z < 1) {
        frame.label.style.display = 'block';
        frame.label.style.left = ((vec.x + 1) / 2 * window.innerWidth) + 'px';
        frame.label.style.top = ((-vec.y + 1) / 2 * window.innerHeight) + 'px';
      } else {
        frame.label.style.display = 'none';
      }
    } else {
      frame.label.style.display = 'none';
    }
  });

  // Room transition check
  const newRoom = getCurrentRoom();
  if (newRoom !== STATE.currentRoom) {
    STATE.lastRoom = STATE.currentRoom;
    STATE.currentRoom = newRoom;
    triggerRoomTransition(newRoom);
  }

  // Room transition animation
  updateRoomTransition(frameScale);

  // Stamina bar
  updateStaminaBar();

  // Debug labels projection
  if (STATE.debugMode && STATE.debugLabels.length > 0) {
    const tempVec = new THREE.Vector3();
    STATE.debugLabels.forEach(label => {
      tempVec.set(label.x, label.y, label.z);
      tempVec.project(camera);
      if (tempVec.z < 1 && tempVec.z > 0) {
        const sx = (tempVec.x + 1) / 2 * window.innerWidth;
        const sy = (-tempVec.y + 1) / 2 * window.innerHeight;
        label.el.style.display = 'block';
        label.el.style.left = sx + 'px';
        label.el.style.top = sy + 'px';
        label.el.style.transform = 'translate(-50%, -100%)';
        // Fade based on distance
        const dist = Math.sqrt((STATE.player.x - label.x) ** 2 + (STATE.player.z - label.z) ** 2);
        label.el.style.opacity = dist < 15 ? '1' : dist < 25 ? '0.5' : '0';
      } else {
        label.el.style.display = 'none';
      }
    });
  }

  // Minimap
  updateMinimap();
  updateHUD();
  syncAvatarStatusUI();
}

// --- Room Transition ---
function triggerRoomTransition(roomName) {
  STATE.roomTransitionText = roomName;
  STATE.roomTransitionTimer = 180; // ~3 seconds at 60fps
  STATE.roomTransitionAlpha = 0;
  const el = document.getElementById('room-transition');
  if (el) {
    el.querySelector('.rt-title').textContent = roomName;
    el.querySelector('.rt-sub').textContent = getSubtitle(roomName);
    el.style.display = 'flex';
  }
}

function getSubtitle(room) {
  if (room.includes('VIP')) return '— Exclusive Collection —';
  if (room.includes('West')) return '— Classical Masters —';
  if (room.includes('East')) return '— Contemporary Works —';
  if (room.includes('Lobby')) return '— Welcome —';
  if (room.includes('Main')) return '— Central Exhibition —';
  return '— Gallery —';
}

function updateRoomTransition(frameScale = 1) {
  if (STATE.roomTransitionTimer <= 0) return;
  STATE.roomTransitionTimer -= frameScale;

  const el = document.getElementById('room-transition');
  if (!el) return;

  const total = 180;
  const t = STATE.roomTransitionTimer;
  const fadeIn = 30;  // frames to fade in
  const hold = 90;    // frames to hold
  const fadeOut = 60;  // frames to fade out

  let alpha = 0;
  const elapsed = total - t;

  if (elapsed < fadeIn) {
    // Fade in
    alpha = elapsed / fadeIn;
  } else if (elapsed < fadeIn + hold) {
    // Hold
    alpha = 1;
  } else if (elapsed < fadeIn + hold + fadeOut) {
    // Fade out
    alpha = 1 - (elapsed - fadeIn - hold) / fadeOut;
  } else {
    alpha = 0;
  }

  el.style.opacity = alpha;

  // Slide up effect during fade in
  const title = el.querySelector('.rt-title');
  const sub = el.querySelector('.rt-sub');
  const line = el.querySelector('.rt-line');
  if (elapsed < fadeIn) {
    const slideUp = (1 - elapsed / fadeIn) * 20;
    title.style.transform = `translateY(${slideUp}px)`;
    sub.style.transform = `translateY(${slideUp + 5}px)`;
    line.style.width = (elapsed / fadeIn * 120) + 'px';
  } else {
    title.style.transform = 'translateY(0)';
    sub.style.transform = 'translateY(0)';
    line.style.width = elapsed < fadeIn + hold ? '120px' : ((1 - (elapsed - fadeIn - hold) / fadeOut) * 120) + 'px';
  }

  if (t <= 0) {
    el.style.display = 'none';
  }
}

// --- Stamina Bar ---
function updateStaminaBar() {
  const bar = document.getElementById('stamina-fill');
  const container = document.getElementById('stamina-bar');
  if (!bar || !container) return;

  const pct = STATE.stamina / STATE.maxStamina;
  bar.style.width = (pct * 100) + '%';

  // Color: gold when full, orange when mid, red when low
  if (pct > 0.5) {
    bar.style.background = `linear-gradient(90deg, #c9a84c, #dbb85c)`;
  } else if (pct > 0.2) {
    bar.style.background = `linear-gradient(90deg, #c97a2c, #dba03c)`;
  } else {
    bar.style.background = `linear-gradient(90deg, #c93030, #e04545)`;
  }

  // Show/hide based on state
  if (STATE.sprinting || STATE.stamina < STATE.maxStamina) {
    container.style.opacity = '1';
  } else {
    container.style.opacity = '0';
  }
}

// --- Minimap ---
function updateMinimap() {
  const canvas = document.getElementById('minimap');
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 150, 150);

  const scale = 3.5;
  const cx = 75, cy = 75;

  // Background
  ctx.fillStyle = 'rgba(10,10,25,0.85)';
  ctx.fillRect(0, 0, 150, 150);

  // Walls
  ctx.strokeStyle = '#c9a84c44';
  ctx.lineWidth = 2;
  // Outer walls
  ctx.strokeRect(cx - 15 * scale, cy - 20 * scale, 30 * scale, 40 * scale);
  // Partitions
  ctx.beginPath();
  ctx.moveTo(cx - 7 * scale, cy - 18 * scale); ctx.lineTo(cx - 7 * scale, cy - 2 * scale);
  ctx.moveTo(cx - 7 * scale, cy + 0 * scale); ctx.lineTo(cx - 7 * scale, cy + 10 * scale);
  ctx.moveTo(cx + 7 * scale, cy - 18 * scale); ctx.lineTo(cx + 7 * scale, cy - 2 * scale);
  ctx.moveTo(cx + 7 * scale, cy + 0 * scale); ctx.lineTo(cx + 7 * scale, cy + 10 * scale);
  ctx.stroke();

  // Player dot
  const px = cx + STATE.player.x * scale;
  const py = cy + STATE.player.z * scale;
  ctx.fillStyle = '#00ff88';
  ctx.beginPath();
  ctx.arc(px, py, 3, 0, Math.PI * 2);
  ctx.fill();

  // Direction
  ctx.strokeStyle = '#00ff88';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(px - Math.sin(STATE.player.rotY) * 8, py - Math.cos(STATE.player.rotY) * 8);
  ctx.stroke();

  // Compass ring
  const compassR = 68;
  const compassCx = 75, compassCy = 75;
  const rot = STATE.player.rotY;

  // Compass circle outline
  ctx.strokeStyle = 'rgba(201,168,76,0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(compassCx, compassCy, compassR, 0, Math.PI * 2);
  ctx.stroke();

  // Cardinal directions (rotate with player view)
  const cardinals = [
    { label: 'N', angle: 0, color: '#ff4444' },
    { label: 'E', angle: Math.PI / 2, color: '#c9a84c' },
    { label: 'S', angle: Math.PI, color: '#c9a84c' },
    { label: 'W', angle: -Math.PI / 2, color: '#c9a84c' },
  ];

  ctx.font = 'bold 10px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  cardinals.forEach(c => {
    // Rotate cardinal position by player's rotation
    const a = c.angle + rot;
    const lx = compassCx + Math.sin(a) * compassR;
    const ly = compassCy + Math.cos(a) * compassR;

    // Background circle behind letter
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.beginPath();
    ctx.arc(lx, ly, 8, 0, Math.PI * 2);
    ctx.fill();

    // Letter
    ctx.fillStyle = c.color;
    ctx.fillText(c.label, lx, ly);
  });

  // Small tick marks for intercardinals
  const intercardinals = [Math.PI / 4, 3 * Math.PI / 4, -Math.PI / 4, -3 * Math.PI / 4];
  ctx.strokeStyle = 'rgba(201,168,76,0.2)';
  ctx.lineWidth = 1;
  intercardinals.forEach(a => {
    const ra = a + rot;
    const x1 = compassCx + Math.sin(ra) * (compassR - 5);
    const y1 = compassCy + Math.cos(ra) * (compassR - 5);
    const x2 = compassCx + Math.sin(ra) * (compassR + 2);
    const y2 = compassCy + Math.cos(ra) * (compassR + 2);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  });
}

function updateHUD() {
  document.getElementById('room-name').textContent = STATE.currentRoom;
  const viewStatus = document.getElementById('view-mode-status');
  if (viewStatus) viewStatus.textContent = `Vista: ${getCameraModeLabel()}`;
  syncFrameUploadUI();
}

function getCurrentRoom() {
  const x = STATE.player.x, z = STATE.player.z;
  if (z < -10) return '🏛️ VIP Gallery';
  if (x < -7) return '🖼️ West Wing';
  if (x > 7) return '🖼️ East Wing';
  if (z > 10) return '🚪 Lobby';
  return '🏠 Main Hall';
}

// --- UI ---
function createUI() {
  // Load Inter font via link tag (not @import which fails in injected styles)
  const fontLink = document.createElement('link');
  fontLink.rel = 'stylesheet';
  fontLink.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap';
  document.head.appendChild(fontLink);

  const style = document.createElement('style');
  style.textContent = `
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { overflow: hidden; font-family: 'Inter', sans-serif; background: #000; }
    canvas { display: block; }

    #crosshair {
      position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
      width: 20px; height: 20px; display: none; pointer-events: none; z-index: 100;
    }
    #crosshair::before, #crosshair::after {
      content: ''; position: absolute; background: rgba(201,168,76,0.7);
    }
    #crosshair::before { width: 2px; height: 100%; left: 50%; transform: translateX(-50%); }
    #crosshair::after { width: 100%; height: 2px; top: 50%; transform: translateY(-50%); }

    #click-prompt {
      position: fixed; top: 0; left: 0; right: 0; bottom: 0;
      display: flex; align-items: center; justify-content: center;
      background: rgba(0,0,0,0.7); z-index: 200; flex-direction: column; gap: 16px;
      cursor: pointer;
    }
    #click-prompt h1 { color: #c9a84c; font-size: 32px; font-weight: 300; letter-spacing: 6px; text-transform: uppercase; }
    #click-prompt p { color: rgba(255,255,255,0.5); font-size: 14px; letter-spacing: 2px; }
    #click-prompt .logo { font-size: 48px; margin-bottom: 10px; }

    #hud {
      position: fixed; top: 20px; left: 20px; z-index: 50; pointer-events: none;
    }
    #room-name {
      color: #c9a84c; font-size: 14px; font-weight: 500; letter-spacing: 3px;
      text-transform: uppercase; background: rgba(0,0,0,0.5);
      padding: 8px 16px; border-radius: 6px; border: 1px solid rgba(201,168,76,0.2);
    }
    #view-mode-status {
      margin-top: 8px; color: rgba(255,255,255,0.55); font-size: 11px;
      letter-spacing: 2px; text-transform: uppercase; background: rgba(0,0,0,0.38);
      padding: 6px 12px; border-radius: 6px; border: 1px solid rgba(201,168,76,0.15);
      display: inline-block;
    }

    #controls-hint {
      position: fixed; bottom: 20px; left: 20px; z-index: 50;
      color: rgba(255,255,255,0.35); font-size: 11px; letter-spacing: 1px;
      line-height: 1.8; pointer-events: none;
    }
    #controls-hint span { color: #c9a84c; font-weight: 600; }

    #minimap-container {
      position: fixed; bottom: 20px; right: 20px; z-index: 50;
      border: 1px solid rgba(201,168,76,0.3); border-radius: 8px; overflow: hidden;
      background: rgba(10,10,25,0.85);
    }
    #minimap { display: block; }

    #upload-btn {
      position: fixed; top: 20px; right: 20px; z-index: 50;
      background: rgba(201,168,76,0.15); border: 1px solid rgba(201,168,76,0.4);
      color: #c9a84c; padding: 10px 20px; border-radius: 8px; cursor: pointer;
      font-family: 'Inter', sans-serif; font-size: 12px; letter-spacing: 2px;
      text-transform: uppercase; transition: all 0.3s;
    }
    #upload-btn:hover { background: rgba(201,168,76,0.3); }

    #upload-panel {
      position: fixed; top: 60px; right: 20px; z-index: 150;
      background: rgba(15,15,30,0.95); border: 1px solid rgba(201,168,76,0.3);
      border-radius: 12px; padding: 20px; width: 300px; display: none;
      backdrop-filter: blur(20px);
    }
    #upload-panel h3 { color: #c9a84c; margin-bottom: 12px; font-weight: 500; letter-spacing: 2px; font-size: 14px; }
    #upload-panel label {
      display: block; padding: 12px; text-align: center; border: 1px dashed rgba(201,168,76,0.4);
      border-radius: 8px; color: rgba(255,255,255,0.5); cursor: pointer; margin-bottom: 12px;
      transition: all 0.3s; font-size: 13px;
    }
    #upload-panel label:hover { border-color: #c9a84c; color: #c9a84c; }
    #upload-panel input[type="file"] { display: none; }
    #upload-panel select, #upload-panel input[type="text"] {
      width: 100%; padding: 8px 12px; background: rgba(255,255,255,0.05);
      border: 1px solid rgba(201,168,76,0.2); border-radius: 6px;
      color: #fff; font-family: 'Inter', sans-serif; font-size: 13px;
      margin-bottom: 10px;
    }
    #upload-panel button {
      width: 100%; padding: 10px; background: #c9a84c; border: none;
      border-radius: 6px; color: #111; font-weight: 600; cursor: pointer;
      font-family: 'Inter', sans-serif; font-size: 13px; letter-spacing: 1px;
      transition: all 0.3s;
    }
    #upload-panel button:hover { background: #dbb85c; }
    #upload-panel .upload-secondary {
      margin-top: 8px; background: rgba(255,255,255,0.08); color: #f3f3f3;
      border: 1px solid rgba(201,168,76,0.25);
    }
    #upload-panel .upload-secondary:hover { background: rgba(255,255,255,0.14); }
    #upload-frame-meta, #upload-storage-status {
      color: rgba(255,255,255,0.58); font-size: 12px; line-height: 1.5;
      margin-bottom: 10px;
    }
    #upload-storage-status { color: rgba(201,168,76,0.85); }

    #frame-detail {
      position: fixed; top: 0; left: 0; right: 0; bottom: 0;
      background: rgba(0,0,0,0.9); z-index: 200; display: none;
      align-items: center; justify-content: center; flex-direction: column;
      cursor: pointer;
    }
    #frame-detail img { max-width: 80vw; max-height: 70vh; border: 3px solid #c9a84c; border-radius: 4px; }
    #frame-detail-title { color: #c9a84c; margin-top: 16px; font-size: 16px; letter-spacing: 3px; }
    #frame-detail-close { color: rgba(255,255,255,0.4); margin-top: 8px; font-size: 12px; }

    #settings-panel {
      position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
      background: rgba(15,15,30,0.95); border: 1px solid rgba(201,168,76,0.3);
      border-radius: 16px; padding: 30px; width: 400px; z-index: 300; display: none;
      backdrop-filter: blur(20px);
    }
    #settings-panel h2 { color: #c9a84c; margin-bottom: 20px; font-weight: 400; letter-spacing: 4px; text-align: center; }
    .setting-row {
      display: flex; justify-content: space-between; align-items: center;
      margin-bottom: 14px; padding: 8px 0; border-bottom: 1px solid rgba(255,255,255,0.05);
    }
    .setting-row label { color: rgba(255,255,255,0.6); font-size: 13px; letter-spacing: 1px; }
    .setting-row input[type="range"] { width: 120px; accent-color: #c9a84c; }
    .setting-row .key-btn {
      background: rgba(201,168,76,0.15); border: 1px solid rgba(201,168,76,0.4);
      color: #c9a84c; padding: 4px 12px; border-radius: 4px; cursor: pointer;
      font-family: 'Inter', sans-serif; font-size: 12px; min-width: 60px; text-align: center;
    }
    .setting-row .key-btn.listening { background: rgba(201,168,76,0.4); animation: pulse 1s infinite; }
    #avatar-status, #avatar-animation-status {
      color: #c9a84c; font-size: 12px; text-align: right; max-width: 190px; line-height: 1.4;
    }
    .adj-btn {
      background: rgba(201,168,76,0.15); border: 1px solid rgba(201,168,76,0.4);
      color: #c9a84c; width: 28px; height: 28px; border-radius: 4px; cursor: pointer;
      font-family: 'Inter', sans-serif; font-size: 16px; font-weight: 600;
      display: flex; align-items: center; justify-content: center; transition: all 0.2s;
    }
    .adj-btn:hover { background: rgba(201,168,76,0.35); }
    @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.5; } }

    #notification {
      position: fixed; top: 80px; left: 50%; transform: translateX(-50%);
      background: rgba(201,168,76,0.2); border: 1px solid rgba(201,168,76,0.5);
      color: #c9a84c; padding: 10px 24px; border-radius: 8px; z-index: 250;
      font-size: 13px; letter-spacing: 1px; display: none; transition: opacity 0.3s;
    }

    #interact-prompt {
      position: fixed; bottom: 100px; left: 50%; transform: translateX(-50%);
      color: #c9a84c; font-size: 13px; letter-spacing: 2px; z-index: 50;
      background: rgba(0,0,0,0.5); padding: 8px 20px; border-radius: 6px;
      border: 1px solid rgba(201,168,76,0.3); display: none; pointer-events: none;
    }

    #online-count {
      position: fixed; top: 20px; left: 50%; transform: translateX(-50%);
      color: rgba(255,255,255,0.4); font-size: 12px; letter-spacing: 2px; z-index: 50;
      pointer-events: none;
    }
  `;
  document.head.appendChild(style);

  document.body.insertAdjacentHTML('beforeend', `
    <div id="crosshair"></div>

    <div id="click-prompt" style="cursor:pointer">
      <div class="logo">🏛️</div>
      <h1>Virtual Museum</h1>
      <p>Click Anywhere to Enter</p>
      <p style="margin-top:8px;font-size:12px;color:rgba(255,255,255,0.3);">WASD Move · Mouse Look · E Interact · V Vista · U Upload · TAB Settings</p>
    </div>

    <div id="hud">
      <div id="room-name">🚪 Lobby</div>
      <div id="view-mode-status">Vista: 1ra persona</div>
    </div>

    <div id="controls-hint">
      <span>W A S D</span> Move &nbsp; <span>SPACE</span> Jump<br>
      <span>E</span> Interact &nbsp; <span>TAB</span> Settings<br>
      <span>SHIFT</span> Sprint &nbsp; <span>V</span> 1ra / 3ra Persona<br>
      <span>U</span> Upload Art<br>
      <span>F3</span> Debug Colliders
    </div>

    <div id="minimap-container">
      <canvas id="minimap" width="150" height="150"></canvas>
    </div>

    <button id="upload-btn">📷 Upload Art</button>

    <div id="upload-panel">
      <h3>🖼️ UPLOAD ARTWORK</h3>
      <label for="file-input">📁 Select Image (JPG / PNG)<input type="file" id="file-input" accept="image/*"></label>
      <input type="text" id="url-input" placeholder="Or paste image URL...">
      <select id="frame-select"></select>
      <div id="upload-frame-meta">Cuadro activo: Frame 01</div>
      <div id="upload-storage-status">Estado: usando arte por defecto</div>
      <button id="upload-confirm-btn">Upload to Frame</button>
      <button id="clear-frame-btn" class="upload-secondary">Clear Frame</button>
    </div>

    <div id="frame-detail">
      <img id="frame-detail-img" src="">
      <div id="frame-detail-title"></div>
      <div id="frame-detail-close">Click anywhere to close</div>
    </div>

    <div id="settings-panel">
      <h2>⚙️ SETTINGS</h2>
      <div class="setting-row">
        <label>Mouse Sensitivity</label>
        <div style="display:flex;align-items:center;gap:8px;">
          <button class="adj-btn" id="sens-down">−</button>
          <span id="sens-val" style="color:#c9a84c;font-size:14px;min-width:30px;text-align:center;">5</span>
          <button class="adj-btn" id="sens-up">+</button>
        </div>
      </div>
      <div class="setting-row">
        <label>Move Speed</label>
        <div style="display:flex;align-items:center;gap:8px;">
          <button class="adj-btn" id="speed-down">−</button>
          <span id="speed-val" style="color:#c9a84c;font-size:14px;min-width:30px;text-align:center;">5</span>
          <button class="adj-btn" id="speed-up">+</button>
        </div>
      </div>
      <div class="setting-row">
        <label>Forward</label>
        <div class="key-btn" data-action="forward">W</div>
      </div>
      <div class="setting-row">
        <label>Backward</label>
        <div class="key-btn" data-action="backward">S</div>
      </div>
      <div class="setting-row">
        <label>Left</label>
        <div class="key-btn" data-action="left">A</div>
      </div>
      <div class="setting-row">
        <label>Right</label>
        <div class="key-btn" data-action="right">D</div>
      </div>
      <div class="setting-row">
        <label>Jump</label>
        <div class="key-btn" data-action="jump">SPACE</div>
      </div>
      <div class="setting-row">
        <label>Camera View</label>
        <button class="key-btn" id="view-toggle-btn" style="min-width:120px;">1RA PERSONA</button>
      </div>
      <div class="setting-row">
        <label>Avatar</label>
        <div id="avatar-status">Museum Guide · procedural</div>
      </div>
      <div class="setting-row">
        <label>Animation State</label>
        <div id="avatar-animation-status">Animacion: idle · sin clips</div>
      </div>
      <div class="setting-row">
        <label>Upload Avatar</label>
        <label style="border:1px dashed rgba(201,168,76,0.4);padding:6px 12px;border-radius:4px;cursor:pointer;color:#c9a84c;font-size:12px;margin:0;">
          📦 GLB File
          <input type="file" accept=".glb,.gltf" id="model-upload-input" style="display:none">
        </label>
      </div>
      <div class="setting-row">
        <label>Upload Animation</label>
        <label style="border:1px dashed rgba(201,168,76,0.4);padding:6px 12px;border-radius:4px;cursor:pointer;color:#c9a84c;font-size:12px;margin:0;">
          🎞️ Clip File
          <input type="file" accept=".glb,.gltf" id="animation-upload-input" style="display:none">
        </label>
      </div>
      <div class="setting-row">
        <label>Reset Avatar</label>
        <button id="avatar-reset-btn" class="key-btn" style="min-width:120px;">DEFAULT</button>
      </div>
    </div>

    <div id="notification"></div>
    <div id="stamina-bar" style="position:fixed;bottom:60px;left:50%;transform:translateX(-50%);width:200px;height:6px;background:rgba(0,0,0,0.5);border-radius:3px;border:1px solid rgba(201,168,76,0.3);z-index:50;opacity:0;transition:opacity 0.4s;pointer-events:none;">
      <div id="stamina-fill" style="width:100%;height:100%;background:linear-gradient(90deg,#c9a84c,#dbb85c);border-radius:3px;transition:width 0.1s,background 0.3s;"></div>
    </div>
    <div id="sprint-label" style="position:fixed;bottom:70px;left:50%;transform:translateX(-50%);color:rgba(201,168,76,0.5);font-size:9px;letter-spacing:2px;z-index:50;pointer-events:none;text-transform:uppercase;">STAMINA</div>
    <div id="interact-prompt">[E] Interact</div>

    <div id="room-transition" style="
      position:fixed;top:0;left:0;right:0;bottom:0;
      display:none;pointer-events:none;z-index:180;
      align-items:center;justify-content:center;flex-direction:column;
      opacity:0;transition:none;
    ">
      <div style="
        background:radial-gradient(ellipse at center, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0) 70%);
        position:absolute;top:0;left:0;right:0;bottom:0;
      "></div>
      <div class="rt-line" style="
        width:0px;height:1px;
        background:linear-gradient(90deg, transparent, #c9a84c, transparent);
        margin-bottom:16px;transition:none;
      "></div>
      <div class="rt-title" style="
        color:#c9a84c;font-size:36px;font-weight:300;
        letter-spacing:10px;text-transform:uppercase;
        font-family:'Georgia','Times New Roman',serif;
        text-shadow:0 0 40px rgba(201,168,76,0.3);
        position:relative;z-index:1;
      "></div>
      <div class="rt-sub" style="
        color:rgba(255,255,255,0.4);font-size:13px;
        letter-spacing:4px;margin-top:10px;
        font-family:'Inter',sans-serif;font-weight:300;
        position:relative;z-index:1;
      "></div>
      <div class="rt-line" style="
        width:0px;height:1px;
        background:linear-gradient(90deg, transparent, #c9a84c, transparent);
        margin-top:16px;transition:none;
      "></div>
    </div>
    <div id="online-count">👤 1 Online — Gallery Museum v1.0</div>
  `);

  // Populate frame selector
  const sel = document.getElementById('frame-select');
  for (let i = 0; i < 18; i++) {
    const opt = document.createElement('option');
    opt.value = i;
    opt.textContent = `Frame ${String(i + 1).padStart(2, '0')}`;
    sel.appendChild(opt);
  }
  setActiveFrameIndex(0);

  // --- Wire up all event listeners (no inline onclick) ---
  document.getElementById('upload-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    toggleUploadPanel();
  });
  document.getElementById('upload-confirm-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    uploadImage();
  });
  document.getElementById('clear-frame-btn').addEventListener('click', async (e) => {
    e.stopPropagation();
    await clearFrameImage(STATE.activeFrameIndex);
    showNotification(`🧹 ${getFrameDisplayName(STATE.activeFrameIndex)} limpiado`);
  });
  document.getElementById('frame-select').addEventListener('change', (e) => {
    setActiveFrameIndex(parseInt(e.target.value, 10));
  });
  document.getElementById('frame-detail').addEventListener('click', () => {
    closeFrameDetail();
  });
  // Sensitivity adjustment
  let sensLevel = 5;
  let speedLevel = 5;

  function updateSens(delta) {
    sensLevel = Math.max(1, Math.min(10, sensLevel + delta));
    STATE.sensitivity = sensLevel * 0.001;
    document.getElementById('sens-val').textContent = sensLevel;
    showNotification(`🎯 Sensitivity: ${sensLevel}/10`);
  }
  function updateSpeed(delta) {
    speedLevel = Math.max(1, Math.min(10, speedLevel + delta));
    STATE.moveSpeed = speedLevel * 0.02;
    document.getElementById('speed-val').textContent = speedLevel;
    showNotification(`🏃 Speed: ${speedLevel}/10`);
  }

  document.getElementById('sens-down').addEventListener('click', (e) => { e.stopPropagation(); updateSens(-1); });
  document.getElementById('sens-up').addEventListener('click', (e) => { e.stopPropagation(); updateSens(1); });
  document.getElementById('speed-down').addEventListener('click', (e) => { e.stopPropagation(); updateSpeed(-1); });
  document.getElementById('speed-up').addEventListener('click', (e) => { e.stopPropagation(); updateSpeed(1); });
  document.getElementById('model-upload-input').addEventListener('change', function() {
    loadCustomModel(this);
  });
  document.getElementById('animation-upload-input').addEventListener('change', function() {
    loadCustomAnimation(this);
  });
  document.getElementById('view-toggle-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    toggleCameraMode();
  });
  document.getElementById('avatar-reset-btn').addEventListener('click', async (e) => {
    e.stopPropagation();
    await resetAvatarToDefault();
  });

  // Wire up key rebind buttons
  document.querySelectorAll('.key-btn[data-action]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      rebindKey(btn);
    });
  });

  // Auto-dismiss click prompt after 5s as fallback
  setTimeout(() => {
    const cp = document.getElementById('click-prompt');
    if (cp && cp.style.display !== 'none') {
      cp.style.opacity = '0.5';
    }
  }, 5000);

  syncFrameUploadUI();
  syncAvatarStatusUI();
}

// --- UI Functions ---
function toggleUploadPanel() {
  const panel = document.getElementById('upload-panel');
  const willOpen = getComputedStyle(panel).display === 'none';
  panel.style.display = willOpen ? 'block' : 'none';
  if (willOpen) {
    const nearestFrame = getNearestFrameIndex(UPLOAD_NEARBY_FRAME_DISTANCE);
    if (nearestFrame !== null) setActiveFrameIndex(nearestFrame);
    document.exitPointerLock();
  } else {
    try { renderer.domElement.requestPointerLock(); } catch(e) {}
  }
}

function toggleSettingsUI() {
  const panel = document.getElementById('settings-panel');
  if (getComputedStyle(panel).display === 'block') {
    panel.style.display = 'none';
    try { renderer.domElement.requestPointerLock(); } catch(e) {}
  } else {
    panel.style.display = 'block';
    document.exitPointerLock();
  }
}

function closeFrameDetail() {
  document.getElementById('frame-detail').style.display = 'none';
  try { renderer.domElement.requestPointerLock(); } catch(e) {}
}

function showNotification(msg) {
  const notif = document.getElementById('notification');
  notif.textContent = msg;
  notif.style.display = 'block';
  notif.style.opacity = '1';
  setTimeout(() => { notif.style.opacity = '0'; setTimeout(() => notif.style.display = 'none', 300); }, 2500);
}

async function uploadImage() {
  const fileInput = document.getElementById('file-input');
  const urlInput = document.getElementById('url-input');
  const frameIdx = parseInt(document.getElementById('frame-select').value, 10);

  if (fileInput.files.length > 0) {
    const file = fileInput.files[0];
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const ok = await loadImageToFrame(frameIdx, dataUrl, {
        persist: true,
        metadata: {
          name: file.name,
          source: 'file'
        }
      });
      if (ok) {
        showNotification(`✅ Imagen subida en ${getFrameDisplayName(frameIdx)}`);
        fileInput.value = '';
        urlInput.value = '';
        toggleUploadPanel();
      }
    } catch (error) {
      console.error(error);
      showNotification('⚠️ No se pudo leer la imagen');
    }
  } else if (urlInput.value.trim()) {
    const ok = await loadImageToFrame(frameIdx, urlInput.value.trim(), {
      persist: true,
      metadata: {
        name: `Remote art ${frameIdx + 1}`,
        source: 'url'
      }
    });
    if (ok) {
      showNotification(`✅ Imagen cargada en ${getFrameDisplayName(frameIdx)}`);
      fileInput.value = '';
      urlInput.value = '';
      toggleUploadPanel();
    }
  } else {
    showNotification('⚠️ Selecciona una imagen o pega una URL');
  }
}

let rebindingElement = null;
function rebindKey(el) {
  if (rebindingElement) rebindingElement.classList.remove('listening');
  el.classList.add('listening');
  rebindingElement = el;

  const handler = (e) => {
    e.preventDefault();
    const action = el.dataset.action;
    KEY_BINDINGS[action] = e.code;
    el.textContent = e.code.replace('Key', '').replace('Space', 'SPACE');
    el.classList.remove('listening');
    rebindingElement = null;
    document.removeEventListener('keydown', handler);
    showNotification(`✅ ${action} bound to ${el.textContent}`);
  };
  document.addEventListener('keydown', handler);
}

async function loadCustomModel(input) {
  if (input.files.length === 0) return;
  const file = input.files[0];
  try {
    const dataUrl = await readFileAsDataUrl(file);
    await applyAvatarFromDataUrl(dataUrl, {
      name: file.name.replace(/\.(glb|gltf)$/i, ''),
      source: 'rigged avatar',
      persist: true
    });
    showNotification('✅ Avatar 3D cargado');
  } catch (error) {
    console.error(error);
    showNotification('⚠️ No se pudo cargar el avatar');
  } finally {
    input.value = '';
  }
}

async function loadCustomAnimation(input) {
  if (input.files.length === 0) return;
  const file = input.files[0];
  try {
    const dataUrl = await readFileAsDataUrl(file);
    await applyAvatarAnimationFromDataUrl(dataUrl, {
      name: file.name.replace(/\.(glb|gltf)$/i, ''),
      persist: true
    });
    showNotification('✅ Animacion incorporada al avatar');
  } catch (error) {
    console.error(error);
    showNotification('⚠️ No se pudo aplicar esa animacion. Debe usar el mismo rig/nombres de huesos.');
  } finally {
    input.value = '';
  }
}

// --- Debug Mode ---
function toggleDebugMode() {
  STATE.debugMode = !STATE.debugMode;

  if (STATE.debugMode) {
    // Create semi-transparent red boxes for all colliders
    const debugMat = new THREE.MeshBasicMaterial({
      color: 0xff0000,
      transparent: true,
      opacity: 0.25,
      wireframe: false,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const wireframeMat = new THREE.MeshBasicMaterial({
      color: 0xff3333,
      wireframe: true,
      transparent: true,
      opacity: 0.6
    });

    STATE.colliders.forEach((col, i) => {
      const w = col.maxX - col.minX;
      const h = col.maxY - col.minY;
      const d = col.maxZ - col.minZ;
      const cx = (col.minX + col.maxX) / 2;
      const cy = (col.minY + col.maxY) / 2;
      const cz = (col.minZ + col.maxZ) / 2;

      const geo = new THREE.BoxGeometry(w, h, d);

      // Solid fill
      const solidMesh = new THREE.Mesh(geo, debugMat);
      solidMesh.position.set(cx, cy, cz);
      solidMesh.name = 'debug_solid_' + i;
      solidMesh.renderOrder = 999;
      scene.add(solidMesh);
      STATE.debugMeshes.push(solidMesh);

      // Wireframe overlay
      const wireMesh = new THREE.Mesh(geo, wireframeMat);
      wireMesh.position.set(cx, cy, cz);
      wireMesh.name = 'debug_wire_' + i;
      wireMesh.renderOrder = 1000;
      scene.add(wireMesh);
      STATE.debugMeshes.push(wireMesh);
    });

    // Create floating labels for each collider
    STATE.colliders.forEach((col, i) => {
      const w = (col.maxX - col.minX).toFixed(1);
      const h = (col.maxY - col.minY).toFixed(1);
      const d = (col.maxZ - col.minZ).toFixed(1);
      const cx = (col.minX + col.maxX) / 2;
      const cy = col.maxY + 0.35;
      const cz = (col.minZ + col.maxZ) / 2;

      const labelDiv = document.createElement('div');
      labelDiv.style.cssText = `
        position:absolute;pointer-events:none;z-index:60;
        color:#ff4444;font-family:'Inter',monospace;font-size:10px;
        background:rgba(0,0,0,0.75);padding:2px 6px;border-radius:3px;
        border:1px solid rgba(255,50,50,0.5);white-space:nowrap;
        text-align:center;line-height:1.4;display:none;
      `;
      labelDiv.innerHTML = `<span style="color:#ff8888;font-weight:700;">#${i}</span><br><span style="color:#ffaa66;font-size:9px;">${w}×${h}×${d}</span>`;
      document.body.appendChild(labelDiv);
      STATE.debugLabels.push({ el: labelDiv, x: cx, y: cy, z: cz });
    });

    // Also show outer boundary walls as debug lines
    const boundGeo = new THREE.BoxGeometry(28.8, 5, 38.8);
    const boundMesh = new THREE.Mesh(boundGeo, new THREE.MeshBasicMaterial({
      color: 0x00ff00,
      wireframe: true,
      transparent: true,
      opacity: 0.3
    }));
    boundMesh.position.set(0, 2.5, 0);
    boundMesh.name = 'debug_boundary';
    boundMesh.renderOrder = 999;
    scene.add(boundMesh);
    STATE.debugMeshes.push(boundMesh);

    showNotification(`🔧 Debug Mode ON — ${STATE.colliders.length} colliders with labels (F3 to toggle)`);
  } else {
    // Remove all debug meshes
    STATE.debugMeshes.forEach(mesh => {
      scene.remove(mesh);
      mesh.geometry.dispose();
      if (mesh.material.dispose) mesh.material.dispose();
    });
    STATE.debugMeshes = [];
    // Remove all debug labels
    STATE.debugLabels.forEach(label => {
      if (label.el && label.el.parentNode) label.el.parentNode.removeChild(label.el);
    });
    STATE.debugLabels = [];
    showNotification('🔧 Debug Mode OFF');
  }
}

// --- Interact prompt ---
function updateInteractPrompt() {
  const px = STATE.player.x, pz = STATE.player.z;
  let nearInteractable = false;
  let nearestFrameIndex = null;
  let nearestFrameDistance = UPLOAD_NEARBY_FRAME_DISTANCE;

  STATE.doors.forEach(door => {
    const dist = Math.sqrt((px - door.position.x) ** 2 + (pz - door.position.z) ** 2);
    if (dist < 3) nearInteractable = true;
  });

  STATE.frames.forEach((frame, idx) => {
    const dist = Math.sqrt((px - frame.position.x) ** 2 + (pz - frame.position.z) ** 2);
    if (dist < 3 && frame.imageUrl) nearInteractable = true;
    if (dist < nearestFrameDistance) {
      nearestFrameDistance = dist;
      nearestFrameIndex = idx;
    }
  });

  STATE.lights.forEach(light => {
    const dist = Math.sqrt((px - light.position.x) ** 2 + (pz - light.position.z) ** 2);
    if (dist < 3) nearInteractable = true;
  });

  if (nearestFrameIndex !== null) setActiveFrameIndex(nearestFrameIndex, false);
  document.getElementById('interact-prompt').style.display = nearInteractable && STATE.mouse.locked ? 'block' : 'none';
}

// --- Resize ---
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- Main Loop ---
function animate(timestamp = performance.now()) {
  if (!STATE.lastFrameTime) {
    STATE.lastFrameTime = timestamp;
  }

  const deltaMs = Math.max(0, timestamp - STATE.lastFrameTime);
  STATE.lastFrameTime = timestamp;
  STATE.frameAccumulatorMs += deltaMs;

  let catchupSteps = 0;
  while (STATE.frameAccumulatorMs >= FIXED_STEP_MS && catchupSteps < MAX_CATCHUP_STEPS) {
    update(1);
    updateInteractPrompt();
    STATE.frameAccumulatorMs -= FIXED_STEP_MS;
    catchupSteps++;
  }

  if (catchupSteps === MAX_CATCHUP_STEPS) {
    STATE.frameAccumulatorMs = 0;
  }

  if (catchupSteps === 0) {
    updateCamera();
  }

  renderer.render(scene, camera);
}

// --- Init ---
createUI();
syncViewModeUI();
buildMuseum();
restoreSavedFrameArt();
loadPlayerModel();
STATE.currentRoom = getCurrentRoom();
STATE.lastRoom = STATE.currentRoom;
updateHUD();
renderer.setAnimationLoop(animate);

window.render_game_to_text = renderGameStateToText;
window.advanceTime = (ms = 16.67) => {
  const steps = Math.max(1, Math.round(ms / (1000 / 60)));
  for (let i = 0; i < steps; i++) {
    update();
    updateInteractPrompt();
  }
  renderer.render(scene, camera);
};
