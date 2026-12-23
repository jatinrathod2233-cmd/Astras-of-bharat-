import * as THREE from 'three';
import {
  AstraId,
  AstraInventoryEntry,
  AstraPickupToast,
  NearbyAstraPickup,
} from '../types/world';
import { ASTRA_CHALLENGE_LOCATIONS, ASTRA_CONFIG, ASTRA_ORDER } from './astraConfig';
import { groundHeightAt } from './worldData';
import { soundEngine } from '../utils/audio';

/**
 * Isolated browser storage key for direct touch-collected Astras.
 * Strictly separate from `astras_divine_quest_v1` so core quest saves,
 * unlock flags, karma, hero stats, and combat state are never modified.
 */
const ISOLATED_INVENTORY_STORAGE_KEY = 'astras_isolated_inventory_v1';

const BURST_PARTICLE_COUNT = 32;
const BURST_DURATION_SEC = 0.85;
const HIT_PROXY_RADIUS = 1.9;

interface PickupNodeConfig {
  id: AstraId;
  x: number;
  y: number;
  z: number;
  groundY: number;
  triggerRadius: number;
  sourceShrineLabel: string;
  renderVisualOrb: boolean;
}

interface PickupNodeRuntime {
  cfg: PickupNodeConfig;
  orbGroup: THREE.Group | null;
  orbCoreMat: THREE.MeshBasicMaterial | null;
  orbHaloMat: THREE.MeshBasicMaterial | null;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  hitProxy: THREE.Mesh;
  currentRingOpacity: number;
}

export interface AstraPickupCallbacks {
  onNearbyChange?: (nearby: NearbyAstraPickup | null) => void;
  onInventoryChange?: (entries: AstraInventoryEntry[]) => void;
  onPickupToast?: (toast: AstraPickupToast) => void;
}

function createBurstParticleTexture(): THREE.CanvasTexture {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size * 0.5,
      size * 0.5,
      1,
      size * 0.5,
      size * 0.5,
      size * 0.5
    );
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.8)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function buildPickupNodeConfigs(): PickupNodeConfig[] {
  const ag = ASTRA_CHALLENGE_LOCATIONS.AGNEYASTRA_TEMPLE;
  const agGround = groundHeightAt(ag.x, ag.z);

  const va = ASTRA_CHALLENGE_LOCATIONS.VARUNASTRA_SHRINE;
  const vaOrbX = va.x;
  const vaOrbZ = va.z - 1.2;
  const vaGround = groundHeightAt(vaOrbX, vaOrbZ);

  const vy = ASTRA_CHALLENGE_LOCATIONS.VAYAVYASTRA_SPIRE;
  const vyBaseGround = groundHeightAt(vy.x, vy.z);
  const vyPlatX = vy.x - 34.5;
  const vyPlatZ = vy.z;
  const vyPlatTopY = vyBaseGround + 24.8;

  const ng = ASTRA_CHALLENGE_LOCATIONS.NAGASTRA_TEMPLE;
  const ngGround = groundHeightAt(ng.x, ng.z);

  const br = ASTRA_CHALLENGE_LOCATIONS.BRAHMASTRA_ALTAR;
  const brGround = groundHeightAt(br.x, br.z);

  return [
    {
      id: 'AGNEYASTRA',
      x: ag.x,
      y: agGround + 2.15,
      z: ag.z,
      groundY: agGround + 0.62,
      triggerRadius: 15.0,
      sourceShrineLabel: 'Ruined Fire Temple',
      renderVisualOrb: true,
    },
    {
      id: 'VARUNASTRA',
      x: vaOrbX,
      y: vaGround + 1.85,
      z: vaOrbZ,
      groundY: vaGround + 0.62,
      triggerRadius: 11.5,
      sourceShrineLabel: 'Sarayu Sunken Shrine',
      renderVisualOrb: false,
    },
    {
      id: 'VAYAVYASTRA',
      x: vyPlatX,
      y: vyPlatTopY + 1.4,
      z: vyPlatZ,
      groundY: vyPlatTopY + 0.14,
      triggerRadius: 11.5,
      sourceShrineLabel: 'Celestial Wind Spire',
      renderVisualOrb: false,
    },
    {
      id: 'NAGASTRA',
      x: ng.x,
      y: ngGround + 2.05,
      z: ng.z,
      groundY: ngGround + 0.56,
      triggerRadius: 15.0,
      sourceShrineLabel: 'Serpent Temple Sanctuary',
      renderVisualOrb: true,
    },
    {
      id: 'BRAHMASTRA',
      x: br.x,
      y: brGround + 1.85,
      z: br.z,
      groundY: brGround + 0.18,
      triggerRadius: 8.5,
      sourceShrineLabel: 'Mahadev Sanctuary Altar',
      renderVisualOrb: false,
    },
  ];
}

function loadIsolatedInventory(): Map<AstraId, AstraInventoryEntry> {
  const map = new Map<AstraId, AstraInventoryEntry>();
  try {
    const raw = window.localStorage.getItem(ISOLATED_INVENTORY_STORAGE_KEY);
    if (!raw) return map;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return map;
    for (let i = 0; i < parsed.length; i++) {
      const item = parsed[i] as Partial<AstraInventoryEntry> | null;
      if (
        item &&
        typeof item.id === 'string' &&
        ASTRA_ORDER.includes(item.id as AstraId) &&
        typeof item.collectedAt === 'number'
      ) {
        const id = item.id as AstraId;
        map.set(id, {
          id,
          collectedAt: item.collectedAt,
          sourceShrineLabel:
            typeof item.sourceShrineLabel === 'string'
              ? item.sourceShrineLabel
              : ASTRA_CONFIG[id].name,
        });
      }
    }
  } catch {
    // Graceful fallback to in-memory inventory when storage is unavailable
  }
  return map;
}

function saveIsolatedInventory(map: Map<AstraId, AstraInventoryEntry>): void {
  try {
    const entries = ASTRA_ORDER.map((id) => map.get(id)).filter(
      (entry): entry is AstraInventoryEntry => Boolean(entry)
    );
    window.localStorage.setItem(ISOLATED_INVENTORY_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota or private-mode restrictions; in-memory state stays valid
  }
}

/**
 * Non-destructive proximity touch-pickup layer for all 5 Astras.
 * Maintains its own isolated inventory and never mutates core quest state,
 * `AstraQuestSystem`, weapon selection, karma, player stats, or main save data.
 */
export class AstraPickupSystem {
  private readonly scene: THREE.Scene;
  private readonly callbacks: AstraPickupCallbacks;
  private readonly rootGroup = new THREE.Group();
  private readonly nodes: PickupNodeRuntime[] = [];
  private readonly inventory: Map<AstraId, AstraInventoryEntry>;

  // Shared disposable geometries & materials
  private readonly hitProxyGeo = new THREE.SphereGeometry(HIT_PROXY_RADIUS, 10, 8);
  private readonly hitProxyMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  private readonly orbCoreGeo = new THREE.OctahedronGeometry(0.62, 1);
  private readonly orbHaloGeo = new THREE.TorusGeometry(0.95, 0.045, 8, 28);
  private readonly ringGeo = new THREE.RingGeometry(1.55, 2.05, 32);

  // Pre-allocated raycasting scratch objects (zero per-tap / per-frame GC)
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly hitTargets: THREE.Object3D[] = [null as unknown as THREE.Object3D];

  // Pre-allocated burst particle effect (zero runtime allocations)
  private readonly burstGeo: THREE.BufferGeometry;
  private readonly burstPositions: Float32Array;
  private readonly burstVelocities: Float32Array;
  private readonly burstMat: THREE.PointsMaterial;
  private readonly burstTex: THREE.CanvasTexture;
  private readonly burstPoints: THREE.Points;
  private burstLife = 0;

  // Proximity tracking without per-frame allocations
  private activeNode: PickupNodeRuntime | null = null;
  private lastEmittedId: AstraId | null = null;
  private lastEmittedCollected = false;

  constructor(scene: THREE.Scene, callbacks: AstraPickupCallbacks = {}) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.inventory = loadIsolatedInventory();
    this.rootGroup.name = 'astra_touch_pickup_layer';

    const configs = buildPickupNodeConfigs();
    for (let i = 0; i < configs.length; i++) {
      const cfg = configs[i];
      const astraCfg = ASTRA_CONFIG[cfg.id];
      const isCollected = this.inventory.has(cfg.id);

      const ringMat = new THREE.MeshBasicMaterial({
        color: astraCfg.primaryHex,
        transparent: true,
        opacity: isCollected ? 0.16 : 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const ringMesh = new THREE.Mesh(this.ringGeo, ringMat);
      ringMesh.rotation.x = -Math.PI * 0.5;
      ringMesh.position.set(cfg.x, cfg.groundY, cfg.z);
      this.rootGroup.add(ringMesh);

      const hitProxy = new THREE.Mesh(this.hitProxyGeo, this.hitProxyMat);
      hitProxy.position.set(cfg.x, cfg.y, cfg.z);
      hitProxy.userData.astraId = cfg.id;
      this.rootGroup.add(hitProxy);

      let orbGroup: THREE.Group | null = null;
      let orbCoreMat: THREE.MeshBasicMaterial | null = null;
      let orbHaloMat: THREE.MeshBasicMaterial | null = null;

      if (cfg.renderVisualOrb) {
        orbGroup = new THREE.Group();
        orbGroup.position.set(cfg.x, cfg.y, cfg.z);

        orbCoreMat = new THREE.MeshBasicMaterial({
          color: astraCfg.primaryHex,
          transparent: true,
          opacity: isCollected ? 0.4 : 0.94,
        });
        const coreMesh = new THREE.Mesh(this.orbCoreGeo, orbCoreMat);
        orbGroup.add(coreMesh);

        orbHaloMat = new THREE.MeshBasicMaterial({
          color: astraCfg.secondaryHex,
          transparent: true,
          opacity: isCollected ? 0.22 : 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const haloMesh = new THREE.Mesh(this.orbHaloGeo, orbHaloMat);
        haloMesh.rotation.x = Math.PI * 0.38;
        orbGroup.add(haloMesh);

        this.rootGroup.add(orbGroup);
      }

      this.nodes.push({
        cfg,
        orbGroup,
        orbCoreMat,
        orbHaloMat,
        ringMesh,
        ringMat,
        hitProxy,
        currentRingOpacity: isCollected ? 0.16 : 0.34,
      });
    }

    // Burst particles pool
    this.burstPositions = new Float32Array(BURST_PARTICLE_COUNT * 3);
    this.burstVelocities = new Float32Array(BURST_PARTICLE_COUNT * 3);
    this.burstGeo = new THREE.BufferGeometry();
    this.burstGeo.setAttribute('position', new THREE.BufferAttribute(this.burstPositions, 3));
    this.burstTex = createBurstParticleTexture();
    this.burstMat = new THREE.PointsMaterial({
      color: 0xffd27a,
      size: 0.65,
      map: this.burstTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.burstPoints = new THREE.Points(this.burstGeo, this.burstMat);
    this.burstPoints.visible = false;
    this.burstPoints.frustumCulled = false;
    this.rootGroup.add(this.burstPoints);

    this.scene.add(this.rootGroup);
    this.emitInventory();
  }

  public getInventorySnapshot(): AstraInventoryEntry[] {
    return ASTRA_ORDER.map((id) => this.inventory.get(id)).filter(
      (entry): entry is AstraInventoryEntry => Boolean(entry)
    );
  }

  public hasAstra(id: AstraId): boolean {
    return this.inventory.has(id);
  }

  public update(
    dt: number,
    elapsed: number,
    playerX: number,
    playerY: number,
    playerZ: number
  ): void {
    let bestNode: PickupNodeRuntime | null = null;
    let bestDistSq = Infinity;

    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      const { cfg } = node;
      const dx = playerX - cfg.x;
      const dy = playerY - cfg.y;
      const dz = playerZ - cfg.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      const radiusSq = cfg.triggerRadius * cfg.triggerRadius;

      if (distSq <= radiusSq && distSq < bestDistSq) {
        bestDistSq = distSq;
        bestNode = node;
      }

      const isCollected = this.inventory.has(cfg.id);
      const isArmed = bestNode === node;
      const targetOpacity = isArmed
        ? isCollected
          ? 0.32
          : 0.78 + Math.sin(elapsed * 4.2) * 0.14
        : isCollected
        ? 0.14
        : 0.3;

      node.currentRingOpacity += (targetOpacity - node.currentRingOpacity) * Math.min(1, dt * 8);
      node.ringMat.opacity = node.currentRingOpacity;
      const ringScale = isArmed ? 1.08 + Math.sin(elapsed * 3.0) * 0.05 : 1.0;
      node.ringMesh.scale.setScalar(ringScale);

      if (node.orbGroup) {
        node.orbGroup.position.y = cfg.y + Math.sin(elapsed * 2.3 + i * 1.1) * 0.22;
        node.orbGroup.rotation.y = elapsed * (isArmed ? 1.65 : 0.75);
        if (node.orbCoreMat) {
          node.orbCoreMat.opacity = isCollected ? 0.38 : isArmed ? 1.0 : 0.88;
        }
        if (node.orbHaloMat) {
          node.orbHaloMat.opacity = isCollected ? 0.18 : isArmed ? 0.9 : 0.62;
        }
      }
    }

    this.activeNode = bestNode;
    const nextId = bestNode ? bestNode.cfg.id : null;
    const nextCollected = bestNode ? this.inventory.has(bestNode.cfg.id) : false;

    if (nextId !== this.lastEmittedId || nextCollected !== this.lastEmittedCollected) {
      this.lastEmittedId = nextId;
      this.lastEmittedCollected = nextCollected;
      if (bestNode) {
        const aCfg = ASTRA_CONFIG[bestNode.cfg.id];
        this.callbacks.onNearbyChange?.({
          id: bestNode.cfg.id,
          name: aCfg.name,
          sanskritTitle: aCfg.sanskritTitle,
          cssAccent: aCfg.cssAccent,
          sourceShrineLabel: bestNode.cfg.sourceShrineLabel,
          distanceM: Math.round(Math.sqrt(bestDistSq)),
          collected: nextCollected,
        });
      } else {
        this.callbacks.onNearbyChange?.(null);
      }
    }

    // Step pickup burst particles
    if (this.burstLife > 0) {
      this.burstLife -= dt;
      if (this.burstLife <= 0) {
        this.burstLife = 0;
        this.burstPoints.visible = false;
        this.burstMat.opacity = 0;
      } else {
        const attr = this.burstGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < BURST_PARTICLE_COUNT; i++) {
          const idx = i * 3;
          this.burstPositions[idx] += this.burstVelocities[idx] * dt;
          this.burstPositions[idx + 1] += this.burstVelocities[idx + 1] * dt;
          this.burstPositions[idx + 2] += this.burstVelocities[idx + 2] * dt;
          this.burstVelocities[idx + 1] -= 3.8 * dt;
        }
        attr.needsUpdate = true;
        this.burstMat.opacity = Math.max(0, this.burstLife / BURST_DURATION_SEC);
      }
    }
  }

  /**
   * Proximity-gated touch/click raycast against ONLY the active Astra's hit-proxy sphere.
   * Returns true if the tap successfully intersected and processed the active Astra.
   */
  public tryTapCollect(
    clientX: number,
    clientY: number,
    domElement: HTMLElement,
    camera: THREE.Camera
  ): boolean {
    const active = this.activeNode;
    if (!active) return false;

    const rect = domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;

    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    camera.updateMatrixWorld();
    active.hitProxy.updateMatrixWorld();
    this.raycaster.setFromCamera(this.pointerNdc, camera);
    this.hitTargets[0] = active.hitProxy;
    const hits = this.raycaster.intersectObjects(this.hitTargets, false);
    if (hits.length === 0) return false;

    return this.collectAstra(active.cfg.id);
  }

  /**
   * Collects the currently armed nearby Astra (used by the floating "Tap to Collect" prompt).
   */
  public collectNearby(): boolean {
    if (!this.activeNode) return false;
    return this.collectAstra(this.activeNode.cfg.id);
  }

  /**
   * Adds the given Astra solely to the isolated inventory without altering any core game state.
   */
  public collectAstra(id: AstraId): boolean {
    if (this.inventory.has(id)) return false;

    const node = this.nodes.find((n) => n.cfg.id === id);
    if (!node) return false;

    const collectedAt = Date.now();
    const entry: AstraInventoryEntry = {
      id,
      collectedAt,
      sourceShrineLabel: node.cfg.sourceShrineLabel,
    };
    this.inventory.set(id, entry);
    saveIsolatedInventory(this.inventory);

    const aCfg = ASTRA_CONFIG[id];
    this.spawnBurst(node.cfg.x, node.cfg.y, node.cfg.z, aCfg.primaryHex);
    soundEngine.playAstraCollect();

    this.emitInventory();
    this.callbacks.onPickupToast?.({
      id,
      name: aCfg.name,
      cssAccent: aCfg.cssAccent,
      sourceShrineLabel: node.cfg.sourceShrineLabel,
      collectedAt,
    });

    if (this.activeNode && this.activeNode.cfg.id === id) {
      this.lastEmittedCollected = true;
      this.callbacks.onNearbyChange?.({
        id,
        name: aCfg.name,
        sanskritTitle: aCfg.sanskritTitle,
        cssAccent: aCfg.cssAccent,
        sourceShrineLabel: node.cfg.sourceShrineLabel,
        distanceM: 0,
        collected: true,
      });
    }
    return true;
  }

  /**
   * Clears ONLY the isolated Astra Inventory bag (never touches core quest saves).
   */
  public clearInventory(): void {
    this.inventory.clear();
    try {
      window.localStorage.removeItem(ISOLATED_INVENTORY_STORAGE_KEY);
    } catch {
      // Ignore storage restrictions
    }
    this.emitInventory();

    if (this.activeNode) {
      const { cfg } = this.activeNode;
      const aCfg = ASTRA_CONFIG[cfg.id];
      this.lastEmittedCollected = false;
      this.callbacks.onNearbyChange?.({
        id: cfg.id,
        name: aCfg.name,
        sanskritTitle: aCfg.sanskritTitle,
        cssAccent: aCfg.cssAccent,
        sourceShrineLabel: cfg.sourceShrineLabel,
        distanceM: 0,
        collected: false,
      });
    }
  }

  private emitInventory(): void {
    this.callbacks.onInventoryChange?.(this.getInventorySnapshot());
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number): void {
    for (let i = 0; i < BURST_PARTICLE_COUNT; i++) {
      const idx = i * 3;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 2.1 + Math.random() * 4.4;
      this.burstPositions[idx] = x;
      this.burstPositions[idx + 1] = y;
      this.burstPositions[idx + 2] = z;
      this.burstVelocities[idx] = Math.sin(phi) * Math.cos(theta) * speed;
      this.burstVelocities[idx + 1] = Math.abs(Math.cos(phi)) * speed + 1.8;
      this.burstVelocities[idx + 2] = Math.sin(phi) * Math.sin(theta) * speed;
    }
    const attr = this.burstGeo.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
    this.burstMat.color.setHex(colorHex);
    this.burstMat.opacity = 1;
    this.burstPoints.visible = true;
    this.burstLife = BURST_DURATION_SEC;
  }

  public dispose(): void {
    this.scene.remove(this.rootGroup);
    this.hitProxyGeo.dispose();
    this.hitProxyMat.dispose();
    this.orbCoreGeo.dispose();
    this.orbHaloGeo.dispose();
    this.ringGeo.dispose();
    this.burstGeo.dispose();
    this.burstMat.dispose();
    this.burstTex.dispose();
    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      node.ringMat.dispose();
      node.orbCoreMat?.dispose();
      node.orbHaloMat?.dispose();
    }
    this.nodes.length = 0;
  }
}
