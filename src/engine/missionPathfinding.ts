import * as THREE from 'three';
import { groundHeightAt } from './worldData';

export interface ActiveGuidanceTarget {
  missionId: string;
  x: number;
  z: number;
  arrivalRadius: number;
  colorHex: number;
  isDeliverMode?: boolean;
}

export interface MissionPathfindingSystem {
  group: THREE.Group;
  update: (
    elapsed: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    target: ActiveGuidanceTarget | null
  ) => void;
}

const ARROW_COUNT = 18;

/**
 * Builds a sleek 3D golden chevron arrow geometry pointing along +Z.
 */
function createChevronGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 1.35);
  shape.lineTo(1.15, -0.45);
  shape.lineTo(0.55, -0.45);
  shape.lineTo(0, 0.42);
  shape.lineTo(-0.55, -0.45);
  shape.lineTo(-1.15, -0.45);
  shape.closePath();

  const geo = new THREE.ShapeGeometry(shape);
  // Rotate from XY to XZ so chevron lies flat and points along +Z
  geo.rotateX(Math.PI / 2);
  return geo;
}

/**
 * 3D Pathfinding Guidance System:
 * - Animated glowing ground chevron trail stretching from the player toward the active objective
 * - Pulsing concentric Objective Circle + tall sky beacon pillar at the destination
 * - Uses MeshBasicMaterial only (zero custom shaders / zero vNormal issues)
 */
export function buildMissionPathfindingSystem(): MissionPathfindingSystem {
  const group = new THREE.Group();
  group.name = 'MissionPathfindingGuidance';

  const chevronGeo = createChevronGeometry();
  const arrows: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];

  for (let i = 0; i < ARROW_COUNT; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(chevronGeo, mat);
    mesh.visible = false;
    mesh.renderOrder = 3;
    group.add(mesh);
    arrows.push({ mesh, mat });
  }

  // Destination Objective Circle + Inner Rotating Ring + Sky Beacon Pillar
  const objectiveGroup = new THREE.Group();
  objectiveGroup.visible = false;

  const outerRingMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.0, 48), outerRingMat);
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.25;
  objectiveGroup.add(outerRing);

  const innerRingMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.66, 12), innerRingMat);
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.32;
  objectiveGroup.add(innerRing);

  const discMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.86, 36), discMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.18;
  objectiveGroup.add(disc);

  const pillarMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const pillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.72, 130, 16, 1, true),
    pillarMat
  );
  pillar.position.y = 65;
  objectiveGroup.add(pillar);

  group.add(objectiveGroup);

  return {
    group,
    update(elapsed, playerX, playerY, playerZ, target) {
      if (!target) {
        objectiveGroup.visible = false;
        for (let i = 0; i < arrows.length; i++) {
          arrows[i].mesh.visible = false;
        }
        return;
      }

      const dx = target.x - playerX;
      const dz = target.z - playerZ;
      const dist = Math.hypot(dx, dz);
      const targetGroundY = groundHeightAt(target.x, target.z);

      // Update Objective Circle at destination
      objectiveGroup.visible = true;
      objectiveGroup.position.set(target.x, targetGroundY, target.z);

      const pulse = 1 + Math.sin(elapsed * 3.4) * 0.06;
      const radius = Math.max(4.5, target.arrivalRadius);
      outerRing.scale.set(radius * pulse, radius * pulse, 1);
      innerRing.scale.set(radius * 0.92, radius * 0.92, 1);
      innerRing.rotation.z = elapsed * 0.85;
      disc.scale.set(radius, radius, 1);
      pillar.scale.set(Math.min(2.4, radius * 0.16), 1, Math.min(2.4, radius * 0.16));

      outerRingMat.color.setHex(target.colorHex);
      innerRingMat.color.setHex(target.colorHex);
      discMat.color.setHex(target.colorHex);
      pillarMat.color.setHex(target.colorHex);

      outerRingMat.opacity = 0.62 + Math.sin(elapsed * 3.6) * 0.24;
      discMat.opacity = 0.10 + Math.sin(elapsed * 2.5) * 0.06;
      pillarMat.opacity = Math.max(0.08, Math.min(0.24, (dist - radius) / 60));

      // Ground Directional Chevron Arrows leading from player toward objective
      if (dist <= 3.5) {
        for (let i = 0; i < arrows.length; i++) {
          arrows[i].mesh.visible = false;
        }
        return;
      }

      const dirX = dx / dist;
      const dirZ = dz / dist;
      const headingYaw = Math.atan2(dirX, dirZ);

      // Span up to 96m ahead (or right up to destination if closer)
      const maxSpan = Math.min(dist - Math.min(radius * 0.45, 4), 96);
      const minStart = 3.2;
      const usableSpan = Math.max(0, maxSpan - minStart);
      const stepSpacing = usableSpan > 0 ? Math.max(4.8, usableSpan / ARROW_COUNT) : 5.0;
      const visibleCount = Math.min(
        ARROW_COUNT,
        Math.max(1, Math.floor(usableSpan / stepSpacing) + 1)
      );

      // Continuous flowing scroll offset so chevrons glide forward toward the goal
      const flowShift = ((elapsed * 7.2) % stepSpacing);

      for (let i = 0; i < ARROW_COUNT; i++) {
        const entry = arrows[i];
        if (i >= visibleCount || usableSpan <= 0.6) {
          entry.mesh.visible = false;
          continue;
        }
        const along = minStart + i * stepSpacing + flowShift;
        if (along > maxSpan + 0.5) {
          entry.mesh.visible = false;
          continue;
        }
        const ax = playerX + dirX * along;
        const az = playerZ + dirZ * along;
        const gY = groundHeightAt(ax, az);
        // Hover slightly higher if Hanuman is flying so arrows remain visible beneath feet
        const ay = playerY > gY + 14 ? Math.max(gY + 0.6, playerY - 3.6) : gY + 0.46;

        entry.mesh.visible = true;
        entry.mesh.position.set(ax, ay, az);
        entry.mesh.rotation.set(0, headingYaw, 0);

        const wave = 0.5 + 0.5 * Math.sin(elapsed * 5.2 - i * 0.65);
        const edgeFade = Math.min(1, (along - minStart + 1.5) / 4) * Math.min(1, (maxSpan - along + 3) / 6);
        const scale = 0.85 + wave * 0.28;
        entry.mesh.scale.set(scale, 1, scale);
        entry.mat.color.setHex(target.colorHex);
        entry.mat.opacity = Math.max(0.18, Math.min(0.95, (0.42 + wave * 0.52) * Math.max(0.35, edgeFade)));
      }
    },
  };
}
