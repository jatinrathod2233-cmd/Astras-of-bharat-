import * as THREE from 'three';
import type {
  AnimationClipData,
  AnimationTrack,
  AxisId,
  Keyframe,
  MechanicalConstraint,
} from './types';

export function axisVector(axis: AxisId): THREE.Vector3 {
  if (axis === 'X') return new THREE.Vector3(1, 0, 0);
  if (axis === 'Y') return new THREE.Vector3(0, 1, 0);
  return new THREE.Vector3(0, 0, 1);
}

/**
 * Clamps a mechanical joint value strictly inside its configured hard limits.
 */
export function clampConstraintValue(c: MechanicalConstraint, raw: number): number {
  if (c.type === 'FIXED') return 0;
  return Math.max(c.minLimit, Math.min(c.maxLimit, raw));
}

/**
 * Evaluates a single keyframe animation track at `timeSec` supporting
 * Linear, Smooth Ease-In-Out, Catmull-Rom Cubic Spline, and Step hold modes.
 */
export function evaluateTrackAtTime(
  track: AnimationTrack | undefined,
  timeSec: number,
  fallbackValue = 0
): number {
  if (!track || track.keyframes.length === 0) return fallbackValue;
  const kfs = track.keyframes;
  if (kfs.length === 1) return kfs[0].value;
  if (timeSec <= kfs[0].time) return kfs[0].value;
  const last = kfs[kfs.length - 1];
  if (timeSec >= last.time) return last.value;

  let i = 0;
  for (let idx = 0; idx < kfs.length - 1; idx++) {
    if (timeSec >= kfs[idx].time && timeSec <= kfs[idx + 1].time) {
      i = idx;
      break;
    }
  }

  const k0 = kfs[i];
  const k1 = kfs[i + 1];
  const span = Math.max(0.0001, k1.time - k0.time);
  const u = Math.max(0, Math.min(1, (timeSec - k0.time) / span));

  if (k0.interpolation === 'STEP') {
    return k0.value;
  }
  if (k0.interpolation === 'LINEAR') {
    return k0.value + (k1.value - k0.value) * u;
  }
  if (k0.interpolation === 'EASE_IN_OUT') {
    const s = u * u * (3 - 2 * u);
    return k0.value + (k1.value - k0.value) * s;
  }

  // CUBIC (Catmull-Rom spline with clamped boundary tangents)
  const km = i > 0 ? kfs[i - 1] : k0;
  const kp = i + 2 < kfs.length ? kfs[i + 2] : k1;
  const p0 = km.value;
  const p1 = k0.value;
  const p2 = k1.value;
  const p3 = kp.value;
  const u2 = u * u;
  const u3 = u2 * u;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * u +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * u3)
  );
}

/**
 * Generates an automatic demo keyframe clip exercising every non-FIXED joint
 * inside its safe mechanical limits.
 */
export function buildAutoDemoClip(constraints: MechanicalConstraint[]): AnimationClipData {
  const duration = 4.0;
  const tracks: AnimationTrack[] = [];

  constraints.forEach((c, idx) => {
    if (c.type === 'FIXED') return;
    const mid = (c.minLimit + c.maxLimit) * 0.5;
    const half = (c.maxLimit - c.minLimit) * 0.36;
    const sign = idx % 2 === 0 ? 1 : -1;
    const vA = Number(clampConstraintValue(c, mid + half * sign).toFixed(2));
    const vB = Number(clampConstraintValue(c, mid - half * sign).toFixed(2));
    tracks.push({
      constraintId: c.id,
      keyframes: [
        { id: `kf_${c.id}_0`, time: 0, value: 0, interpolation: 'EASE_IN_OUT' },
        { id: `kf_${c.id}_1`, time: 1.25, value: vA, interpolation: 'CUBIC' },
        { id: `kf_${c.id}_2`, time: 2.75, value: vB, interpolation: 'EASE_IN_OUT' },
        { id: `kf_${c.id}_3`, time: duration, value: 0, interpolation: 'EASE_IN_OUT' },
      ],
    });
  });

  return {
    id: `clip_auto_${Date.now()}`,
    name: 'Auto Cycle',
    duration,
    fps: 30,
    loop: true,
    tracks,
  };
}

/**
 * Inserts or updates a keyframe on the specified constraint track at `timeSec`.
 */
export function upsertKeyframe(
  clip: AnimationClipData,
  constraintId: string,
  timeSec: number,
  value: number,
  interpolation: Keyframe['interpolation'] = 'EASE_IN_OUT'
): AnimationClipData {
  const t = Number(Math.max(0, Math.min(clip.duration, timeSec)).toFixed(3));
  const v = Number(value.toFixed(3));
  const nextTracks = clip.tracks.map((tr) => ({
    ...tr,
    keyframes: [...tr.keyframes],
  }));

  let track = nextTracks.find((tr) => tr.constraintId === constraintId);
  if (!track) {
    track = { constraintId, keyframes: [] };
    nextTracks.push(track);
  }

  const existingIdx = track.keyframes.findIndex((k) => Math.abs(k.time - t) < 0.035);
  if (existingIdx >= 0) {
    track.keyframes[existingIdx] = {
      ...track.keyframes[existingIdx],
      time: t,
      value: v,
      interpolation,
    };
  } else {
    track.keyframes.push({
      id: `kf_${constraintId}_${Math.round(t * 1000)}_${Math.floor(Math.random() * 999)}`,
      time: t,
      value: v,
      interpolation,
    });
  }
  track.keyframes.sort((a, b) => a.time - b.time);

  return {
    ...clip,
    tracks: nextTracks,
  };
}

/**
 * Bakes the active studio keyframe clip into a native Three.js AnimationClip
 * suitable for GLTFExporter (.glb export) or Three.js AnimationMixer playback!
 */
export function bakeClipToThreeAnimationClip(
  clip: AnimationClipData,
  constraints: MechanicalConstraint[],
  pivotObjects: Map<string, THREE.Group>,
  restPositions: Map<string, THREE.Vector3>
): THREE.AnimationClip {
  const fps = Math.max(12, Math.min(60, clip.fps || 30));
  const stepCount = Math.max(2, Math.ceil(clip.duration * fps));
  const times: number[] = [];
  for (let s = 0; s <= stepCount; s++) {
    times.push((s / stepCount) * clip.duration);
  }

  const tracks: THREE.KeyframeTrack[] = [];
  const q = new THREE.Quaternion();
  const q2 = new THREE.Quaternion();
  const axisX = new THREE.Vector3(1, 0, 0);
  const axisY = new THREE.Vector3(0, 1, 0);
  const axisZ = new THREE.Vector3(0, 0, 1);

  for (const c of constraints) {
    if (c.type === 'FIXED') continue;
    const pivot = pivotObjects.get(c.segmentId);
    const restPos = restPositions.get(c.segmentId);
    const animTrack = clip.tracks.find((tr) => tr.constraintId === c.id);
    if (!pivot || !restPos || !animTrack || animTrack.keyframes.length === 0) continue;

    if (c.type === 'SLIDER') {
      const vals: number[] = [];
      for (const t of times) {
        const d = clampConstraintValue(c, evaluateTrackAtTime(animTrack, t, 0));
        vals.push(
          restPos.x + (c.axis === 'X' ? d : 0),
          restPos.y + (c.axis === 'Y' ? d : 0),
          restPos.z + (c.axis === 'Z' ? d : 0)
        );
      }
      tracks.push(new THREE.VectorKeyframeTrack(`${pivot.name}.position`, times, vals));
    } else if (c.type === 'HINGE') {
      const a = c.axis === 'X' ? axisX : c.axis === 'Y' ? axisY : axisZ;
      const vals: number[] = [];
      for (const t of times) {
        const deg = clampConstraintValue(c, evaluateTrackAtTime(animTrack, t, 0));
        q.setFromAxisAngle(a, THREE.MathUtils.degToRad(deg));
        vals.push(q.x, q.y, q.z, q.w);
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(`${pivot.name}.quaternion`, times, vals));
    } else if (c.type === 'BALL') {
      const vals: number[] = [];
      for (const t of times) {
        const deg = clampConstraintValue(c, evaluateTrackAtTime(animTrack, t, 0));
        const rad = THREE.MathUtils.degToRad(deg);
        q.setFromAxisAngle(axisX, rad);
        q2.setFromAxisAngle(axisZ, rad * 0.35);
        q.multiply(q2);
        vals.push(q.x, q.y, q.z, q.w);
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(`${pivot.name}.quaternion`, times, vals));
    }
  }

  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}
