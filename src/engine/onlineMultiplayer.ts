import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase/config';
import {
  getHeroPreset,
  LAN_HERO_PRESETS,
  sanitizeLanName,
  type LanPlayerState,
} from '../shared/lanMultiplayer';
import type { AstraId, MountKind } from '../types/world';

export const ONLINE_MAX_PLAYERS = 6;
export const ONLINE_SYNC_INTERVAL_MS = 450; // ~2.2 Hz quota-safe Firestore sync
const HEARTBEAT_INTERVAL_MS = 20_000;
const STALE_PLAYER_MS = 45_000;
const VALID_HERO_IDS = new Set(LAN_HERO_PRESETS.map((h) => h.id));
const VALID_MOUNT_KINDS = new Set<MountKind>(['NONE', 'RATHA', 'HORSE', 'ELEPHANT']);
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface OnlineRoomSummary {
  roomId: string;
  roomCode: string;
  roomName: string;
  hostUid: string;
  maxPlayers: number;
  status: 'OPEN' | 'CLOSED';
}

export interface OnlinePlayerSummary {
  id: string;
  name: string;
  heroId: string;
  accentHex: string;
  isHost: boolean;
  isSelf: boolean;
}

export interface OnlineSessionSnapshot {
  authReady: boolean;
  signedIn: boolean;
  userUid: string | null;
  userDisplayName: string | null;
  active: boolean;
  connecting: boolean;
  isHost: boolean;
  roomId: string | null;
  roomCode: string | null;
  roomName: string | null;
  hostUid: string | null;
  players: OnlinePlayerSummary[];
  openRooms: OnlineRoomSummary[];
  loadingRooms: boolean;
  error: string | null;
}

export interface LocalOnlinePublishPayload {
  name: string;
  heroId: string;
  accentHex: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  horizSpeed: number;
  grounded: boolean;
  sprint: boolean;
  aiming: boolean;
  mountKind: MountKind;
  hp: number;
  maxHp: number;
  selectedAstra: AstraId | null;
}

function generateOnlineRoomCode(): string {
  const arr = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i++) {
      arr[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += ROOM_CODE_ALPHABET[arr[i] % ROOM_CODE_ALPHABET.length];
  }
  return out;
}

export function sanitizeOnlineRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

function sanitizeRoomName(raw: string): string {
  const clean = raw.trim().replace(/\s+/g, ' ').slice(0, 28);
  return clean.length > 0 ? clean : 'Ayodhya Online';
}

function clampFinite(v: number, min: number, max: number, fallback = 0): number {
  if (!Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

function formatReadableError(err: unknown): string {
  if (err instanceof Error) {
    if (err.message.includes('auth/unauthorized-domain')) {
      const host =
        typeof window !== 'undefined' && window.location.hostname
          ? window.location.hostname
          : '(unknown domain)';
      return `Google popup is not yet authorized on "${host}". Use Gmail & Password Login / Create ID right below to play immediately! (Or add "${host}" in Firebase Console → Authentication → Settings → Authorized domains.)`;
    }
    if (err.message.includes('auth/operation-not-allowed')) {
      return 'Email/Password sign-in is disabled in Firebase Console. Enable it in Authentication → Sign-in method → Email/Password.';
    }
    if (err.message.includes('auth/invalid-email')) {
      return 'Please enter a valid Gmail / email address.';
    }
    if (err.message.includes('auth/weak-password')) {
      return 'Password must be at least 6 characters long.';
    }
    if (err.message.includes('auth/email-already-in-use')) {
      return 'This Gmail already has an ID. Switch to Login and enter your password.';
    }
    if (
      err.message.includes('auth/invalid-credential') ||
      err.message.includes('auth/wrong-password') ||
      err.message.includes('auth/user-not-found')
    ) {
      return 'Incorrect Gmail or password. Try again or switch to Create New ID.';
    }
    if (err.message.includes('auth/too-many-requests')) {
      return 'Too many attempts. Please wait a minute and try again.';
    }
    if (err.message.includes('auth/popup-blocked')) {
      return 'Sign-in popup blocked. Use Gmail & Password login below, or allow popups.';
    }
    if (err.message.includes('auth/popup-closed-by-user')) {
      return 'Google sign-in was cancelled.';
    }
    if (err.message.includes('permission-denied')) {
      return 'Permission denied by Firestore rules. Please sign in and try again.';
    }
    if (err.message.includes('the client is offline')) {
      return 'You appear to be offline. Check your internet connection.';
    }
    return err.message.length > 160 ? `${err.message.slice(0, 160)}...` : err.message;
  }
  return 'Unexpected online multiplayer error.';
}

function timestampToMs(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

export class OnlineMultiplayerClient {
  private listeners = new Set<(snap: OnlineSessionSnapshot) => void>();
  private remoteStateListeners = new Set<(players: LanPlayerState[], localUid: string | null) => void>();
  private unsubAuth: Unsubscribe | null = null;
  private unsubRoom: Unsubscribe | null = null;
  private unsubPlayers: Unsubscribe | null = null;
  private stalePruneTimer: number | null = null;
  private latestRemoteRawDocs: Array<{ id: string; data: Record<string, unknown>; updatedAtMs: number }> = [];
  private seqCounter = 0;

  private lastPublishMs = 0;
  private lastPublished: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    heroId: string;
    name: string;
    hp: number;
    maxHp: number;
    mountKind: MountKind;
    aiming: boolean;
    sprint: boolean;
    grounded: boolean;
    selectedAstra: string;
  } | null = null;
  private publishInFlight = false;
  private hasCreatedPlayerDoc = false;

  private snap: OnlineSessionSnapshot = {
    authReady: false,
    signedIn: false,
    userUid: null,
    userDisplayName: null,
    active: false,
    connecting: false,
    isHost: false,
    roomId: null,
    roomCode: null,
    roomName: null,
    hostUid: null,
    players: [],
    openRooms: [],
    loadingRooms: false,
    error: null,
  };

  constructor() {
    this.unsubAuth = onAuthStateChanged(auth, (user: User | null) => {
      const signedIn = Boolean(user);
      const nextUid = user?.uid ?? null;
      const prevUid = this.snap.userUid;
      this.patch({
        authReady: true,
        signedIn,
        userUid: nextUid,
        userDisplayName: user?.displayName ?? null,
      });
      if (!signedIn && this.snap.active) {
        this.teardownRoomListeners(true);
      } else if (prevUid && nextUid && prevUid !== nextUid && this.snap.active) {
        this.teardownRoomListeners(true);
      }
    });
  }

  public getSnapshot(): OnlineSessionSnapshot {
    return this.snap;
  }

  public getLocalPlayerId(): string | null {
    return this.snap.active ? this.snap.userUid : null;
  }

  public isActive(): boolean {
    return this.snap.active && Boolean(this.snap.roomId) && Boolean(this.snap.userUid);
  }

  public subscribe(listener: (snap: OnlineSessionSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snap);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public subscribeRemotePlayers(
    listener: (players: LanPlayerState[], localUid: string | null) => void
  ): () => void {
    this.remoteStateListeners.add(listener);
    return () => {
      this.remoteStateListeners.delete(listener);
    };
  }

  public clearError(): void {
    if (this.snap.error) {
      this.patch({ error: null });
    }
  }

  public async signInWithGoogle(): Promise<boolean> {
    this.patch({ connecting: true, error: null });
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      this.patch({
        connecting: false,
        authReady: true,
        signedIn: true,
        userUid: cred.user.uid,
        userDisplayName: cred.user.displayName ?? null,
      });
      return true;
    } catch (err) {
      this.patch({ connecting: false, error: formatReadableError(err) });
      return false;
    }
  }

  public async signUpWithEmail(
    rawEmail: string,
    rawPassword: string,
    rawDisplayName: string
  ): Promise<boolean> {
    const email = rawEmail.trim().toLowerCase();
    const password = rawPassword;
    const displayName = sanitizeLanName(rawDisplayName, email.split('@')[0] || 'Warrior').slice(0, 20);
    if (!email || !email.includes('@')) {
      this.patch({ error: 'Please enter a valid Gmail / email address.' });
      return false;
    }
    if (password.length < 6) {
      this.patch({ error: 'Password must be at least 6 characters.' });
      return false;
    }

    this.patch({ connecting: true, error: null });
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      try {
        await updateProfile(cred.user, { displayName });
      } catch {
        // Non-fatal display name update failure
      }
      this.patch({
        connecting: false,
        authReady: true,
        signedIn: true,
        userUid: cred.user.uid,
        userDisplayName: displayName,
      });
      return true;
    } catch (err) {
      this.patch({ connecting: false, error: formatReadableError(err) });
      return false;
    }
  }

  public async signInWithEmail(
    rawEmail: string,
    rawPassword: string
  ): Promise<boolean> {
    const email = rawEmail.trim().toLowerCase();
    const password = rawPassword;
    if (!email || !email.includes('@')) {
      this.patch({ error: 'Please enter a valid Gmail / email address.' });
      return false;
    }
    if (!password) {
      this.patch({ error: 'Please enter your password.' });
      return false;
    }

    this.patch({ connecting: true, error: null });
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      this.patch({
        connecting: false,
        authReady: true,
        signedIn: true,
        userUid: cred.user.uid,
        userDisplayName: cred.user.displayName ?? email.split('@')[0] ?? null,
      });
      return true;
    } catch (err) {
      this.patch({ connecting: false, error: formatReadableError(err) });
      return false;
    }
  }

  public async signOutUser(): Promise<void> {
    if (this.snap.active) {
      await this.leaveRoom();
    }
    try {
      await signOut(auth);
      this.patch({
        signedIn: false,
        userUid: null,
        userDisplayName: null,
        openRooms: [],
        error: null,
      });
    } catch (err) {
      this.patch({ error: formatReadableError(err) });
    }
  }

  public async refreshOpenRooms(): Promise<void> {
    if (!auth.currentUser) {
      this.patch({ openRooms: [] });
      return;
    }
    this.patch({ loadingRooms: true, error: null });
    const colPath = 'onlineRooms';
    try {
      const q = query(
        collection(db, colPath),
        where('status', '==', 'OPEN'),
        limit(20)
      );
      const res = await getDocs(q);
      const rooms: OnlineRoomSummary[] = [];
      res.forEach((docSnap) => {
        const d = docSnap.data();
        if (d.status === 'OPEN' && typeof d.roomCode === 'string') {
          rooms.push({
            roomId: docSnap.id,
            roomCode: d.roomCode,
            roomName: typeof d.roomName === 'string' ? d.roomName : 'Ayodhya Online',
            hostUid: typeof d.hostUid === 'string' ? d.hostUid : '',
            maxPlayers: typeof d.maxPlayers === 'number' ? d.maxPlayers : ONLINE_MAX_PLAYERS,
            status: 'OPEN',
          });
        }
      });
      this.patch({ openRooms: rooms, loadingRooms: false });
    } catch (err) {
      this.patch({ loadingRooms: false, error: formatReadableError(err) });
      try {
        handleFirestoreError(err, OperationType.LIST, colPath);
      } catch {
        // Logged structured error; UI error already updated.
      }
    }
  }

  public async createRoom(
    rawRoomName: string,
    rawPlayerName: string,
    rawHeroId: string
  ): Promise<boolean> {
    const user = auth.currentUser;
    if (!user) {
      this.patch({ error: 'Please sign in first to create an online room.' });
      return false;
    }

    if (this.snap.active) {
      await this.leaveRoom();
    }

    const roomCode = generateOnlineRoomCode();
    const roomId = roomCode;
    const roomName = sanitizeRoomName(rawRoomName);
    const roomPath = `onlineRooms/${roomId}`;

    this.patch({ connecting: true, error: null });
    try {
      await setDoc(doc(db, 'onlineRooms', roomId), {
        roomId,
        roomCode,
        roomName,
        hostUid: user.uid,
        maxPlayers: ONLINE_MAX_PLAYERS,
        status: 'OPEN',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      this.beginRoomSession(roomId, roomCode, roomName, user.uid, rawPlayerName, rawHeroId);
      return true;
    } catch (err) {
      this.patch({ connecting: false, error: formatReadableError(err) });
      try {
        handleFirestoreError(err, OperationType.CREATE, roomPath);
      } catch {
        // Logged structured error; keep UI responsive.
      }
      return false;
    }
  }

  public async joinRoom(
    rawRoomCode: string,
    rawPlayerName: string,
    rawHeroId: string
  ): Promise<boolean> {
    const user = auth.currentUser;
    if (!user) {
      this.patch({ error: 'Please sign in first to join an online room.' });
      return false;
    }

    const roomCode = sanitizeOnlineRoomCode(rawRoomCode);
    if (roomCode.length < 4) {
      this.patch({ error: 'Enter a valid 6-character room code.' });
      return false;
    }

    if (this.snap.active) {
      await this.leaveRoom();
    }

    const roomPath = `onlineRooms/${roomCode}`;
    this.patch({ connecting: true, error: null });
    try {
      const roomSnap = await getDoc(doc(db, 'onlineRooms', roomCode));
      if (!roomSnap.exists()) {
        this.patch({ connecting: false, error: `Room "${roomCode}" was not found.` });
        return false;
      }
      const roomData = roomSnap.data();
      if (roomData.status !== 'OPEN') {
        this.patch({ connecting: false, error: `Room "${roomCode}" is closed.` });
        return false;
      }

      const playersQuery = query(
        collection(db, 'onlineRooms', roomCode, 'players'),
        where('roomId', '==', roomCode),
        limit(12)
      );
      const playersSnap = await getDocs(playersQuery);
      const nowMs = Date.now();
      let activeOthers = 0;
      playersSnap.forEach((pDoc) => {
        if (pDoc.id === user.uid) return;
        const pTime = timestampToMs(pDoc.data().updatedAt);
        if (nowMs - pTime < STALE_PLAYER_MS) {
          activeOthers++;
        }
      });
      const maxPlayers =
        typeof roomData.maxPlayers === 'number' ? roomData.maxPlayers : ONLINE_MAX_PLAYERS;
      if (activeOthers >= maxPlayers) {
        this.patch({ connecting: false, error: `Room "${roomCode}" is full (${maxPlayers}/${maxPlayers}).` });
        return false;
      }

      const roomName =
        typeof roomData.roomName === 'string' ? roomData.roomName : 'Ayodhya Online';
      const hostUid = typeof roomData.hostUid === 'string' ? roomData.hostUid : '';
      this.beginRoomSession(roomCode, roomCode, roomName, hostUid, rawPlayerName, rawHeroId);
      return true;
    } catch (err) {
      this.patch({ connecting: false, error: formatReadableError(err) });
      try {
        handleFirestoreError(err, OperationType.GET, roomPath);
      } catch {
        // Logged structured error.
      }
      return false;
    }
  }

  public async quickStartOnline(
    rawPlayerName: string,
    rawHeroId: string
  ): Promise<boolean> {
    if (!auth.currentUser) {
      const ok = await this.signInWithGoogle();
      if (!ok) return false;
    }

    const user = auth.currentUser;
    if (!user) return false;

    if (this.isActive()) {
      return true;
    }

    this.patch({ connecting: true, error: null });
    const colPath = 'onlineRooms';
    try {
      const q = query(
        collection(db, colPath),
        where('status', '==', 'OPEN'),
        limit(20)
      );
      const res = await getDocs(q);
      const candidates: OnlineRoomSummary[] = [];
      res.forEach((docSnap) => {
        const d = docSnap.data();
        if (d.status === 'OPEN' && typeof d.roomCode === 'string') {
          candidates.push({
            roomId: docSnap.id,
            roomCode: d.roomCode,
            roomName: typeof d.roomName === 'string' ? d.roomName : 'Ayodhya Online',
            hostUid: typeof d.hostUid === 'string' ? d.hostUid : '',
            maxPlayers: typeof d.maxPlayers === 'number' ? d.maxPlayers : ONLINE_MAX_PLAYERS,
            status: 'OPEN',
          });
        }
      });

      for (let i = 0; i < candidates.length; i++) {
        const candidate = candidates[i];
        const joined = await this.joinRoom(candidate.roomCode, rawPlayerName, rawHeroId);
        if (joined) {
          return true;
        }
      }

      return await this.createRoom('Ayodhya Online', rawPlayerName, rawHeroId);
    } catch (err) {
      this.patch({ connecting: false, error: formatReadableError(err) });
      try {
        handleFirestoreError(err, OperationType.LIST, colPath);
      } catch {
        // Logged structured error; keep UI responsive.
      }
      return false;
    }
  }

  private beginRoomSession(
    roomId: string,
    roomCode: string,
    roomName: string,
    hostUid: string,
    rawPlayerName: string,
    rawHeroId: string
  ): void {
    const user = auth.currentUser;
    if (!user) return;

    this.teardownRoomListeners(false);
    this.hasCreatedPlayerDoc = false;
    this.lastPublished = null;
    this.lastPublishMs = 0;
    this.latestRemoteRawDocs = [];

    const isHost = hostUid === user.uid;
    const preset = getHeroPreset(rawHeroId);
    const cleanName = sanitizeLanName(rawPlayerName || user.displayName || preset.label, preset.label);

    this.patch({
      active: true,
      connecting: false,
      isHost,
      roomId,
      roomCode,
      roomName,
      hostUid,
      players: [
        {
          id: user.uid,
          name: cleanName,
          heroId: preset.id,
          accentHex: preset.accentHex,
          isHost,
          isSelf: true,
        },
      ],
      error: null,
    });

    // Listen to parent room status so clients cleanly leave if host closes the room.
    const roomDocPath = `onlineRooms/${roomId}`;
    this.unsubRoom = onSnapshot(
      doc(db, 'onlineRooms', roomId),
      (snap) => {
        if (!snap.exists()) {
          this.teardownRoomListeners(true, 'Room was closed by the host.');
          return;
        }
        const d = snap.data();
        if (d.status !== 'OPEN') {
          this.teardownRoomListeners(true, 'Room was closed by the host.');
        }
      },
      (err) => {
        this.patch({ error: formatReadableError(err) });
        try {
          handleFirestoreError(err, OperationType.GET, roomDocPath);
        } catch {
          // Structured error logged.
        }
      }
    );

    // Bounded live listener on players subcollection filtered by roomId (matches security rule).
    const playersColPath = `onlineRooms/${roomId}/players`;
    const playersQuery = query(
      collection(db, 'onlineRooms', roomId, 'players'),
      where('roomId', '==', roomId),
      limit(12)
    );
    this.unsubPlayers = onSnapshot(
      playersQuery,
      (querySnap) => {
        const docs: Array<{ id: string; data: Record<string, unknown>; updatedAtMs: number }> = [];
        querySnap.forEach((pSnap) => {
          const data = pSnap.data() as Record<string, unknown>;
          docs.push({
            id: pSnap.id,
            data,
            updatedAtMs: timestampToMs(data.updatedAt),
          });
        });
        this.latestRemoteRawDocs = docs;
        this.emitFilteredPlayers();
      },
      (err) => {
        this.patch({ error: formatReadableError(err) });
        try {
          handleFirestoreError(err, OperationType.LIST, playersColPath);
        } catch {
          // Structured error logged.
        }
      }
    );

    // Prune stale avatars visually if another player disconnects abruptly.
    if (this.stalePruneTimer !== null) {
      window.clearInterval(this.stalePruneTimer);
    }
    this.stalePruneTimer = window.setInterval(() => {
      if (this.snap.active) {
        this.emitFilteredPlayers();
      }
    }, 10_000);
  }

  private emitFilteredPlayers(): void {
    const localUid = this.snap.userUid;
    const hostUid = this.snap.hostUid;
    const nowMs = Date.now();
    const roster: OnlinePlayerSummary[] = [];
    const remoteStates: LanPlayerState[] = [];

    for (let i = 0; i < this.latestRemoteRawDocs.length; i++) {
      const entry = this.latestRemoteRawDocs[i];
      const d = entry.data;
      const isSelf = entry.id === localUid;
      if (!isSelf && nowMs - entry.updatedAtMs > STALE_PLAYER_MS) {
        continue;
      }

      const rawHero = typeof d.heroId === 'string' && VALID_HERO_IDS.has(d.heroId) ? d.heroId : 'RAM';
      const preset = getHeroPreset(rawHero);
      const name = typeof d.name === 'string' && d.name.trim().length > 0 ? d.name : preset.label;
      const accentHex =
        typeof d.accentHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(d.accentHex)
          ? d.accentHex
          : preset.accentHex;

      roster.push({
        id: entry.id,
        name,
        heroId: rawHero,
        accentHex,
        isHost: entry.id === hostUid,
        isSelf,
      });

      if (!isSelf) {
        const mountKind: MountKind =
          typeof d.mountKind === 'string' && VALID_MOUNT_KINDS.has(d.mountKind as MountKind)
            ? (d.mountKind as MountKind)
            : 'NONE';
        remoteStates.push({
          id: entry.id,
          name,
          heroId: rawHero,
          accentHex,
          x: typeof d.x === 'number' ? d.x : 0,
          y: typeof d.y === 'number' ? d.y : 0,
          z: typeof d.z === 'number' ? d.z : 0,
          yaw: typeof d.yaw === 'number' ? d.yaw : 0,
          vx: typeof d.vx === 'number' ? d.vx : 0,
          vz: typeof d.vz === 'number' ? d.vz : 0,
          horizSpeed: typeof d.horizSpeed === 'number' ? d.horizSpeed : 0,
          grounded: Boolean(d.grounded),
          walkPhase: 0,
          aiming: Boolean(d.aiming),
          stealth: false,
          sprint: Boolean(d.sprint),
          mountKind,
          mountedVehicleId: null,
          seatIndex: null,
          hp: typeof d.hp === 'number' ? d.hp : 100,
          maxHp: typeof d.maxHp === 'number' ? d.maxHp : 100,
          selectedAstra: typeof d.selectedAstra === 'string' && d.selectedAstra.length > 0
            ? (d.selectedAstra as AstraId)
            : null,
          seq: ++this.seqCounter,
        });
      }
    }

    this.patch({ players: roster });
    this.remoteStateListeners.forEach((fn) => fn(remoteStates, localUid));
  }

  public publishLocalState(payload: LocalOnlinePublishPayload, force = false): void {
    if (!this.isActive() || !this.snap.roomId || !this.snap.userUid) return;
    const user = auth.currentUser;
    if (!user) return;
    if (this.publishInFlight) return;

    const nowMs = Date.now();
    if (!force && this.hasCreatedPlayerDoc && nowMs - this.lastPublishMs < ONLINE_SYNC_INTERVAL_MS) {
      return;
    }

    const hero = getHeroPreset(payload.heroId);
    const cleanName = sanitizeLanName(payload.name || hero.label, hero.label).slice(0, 20);
    const maxHp = Math.round(clampFinite(payload.maxHp, 1, 5000, 100));
    const hp = Math.round(clampFinite(payload.hp, 0, maxHp, maxHp));
    const mountKind: MountKind = VALID_MOUNT_KINDS.has(payload.mountKind)
      ? payload.mountKind
      : 'NONE';
    const x = Number(clampFinite(payload.x, -10000, 10000, 0).toFixed(2));
    const y = Number(clampFinite(payload.y, -50, 3500, 0).toFixed(2));
    const z = Number(clampFinite(payload.z, -10000, 10000, 0).toFixed(2));
    const yaw = Number(clampFinite(payload.yaw, -100, 100, 0).toFixed(3));
    const vx = Number(clampFinite(payload.vx, -200, 200, 0).toFixed(2));
    const vz = Number(clampFinite(payload.vz, -200, 200, 0).toFixed(2));
    const horizSpeed = Number(clampFinite(payload.horizSpeed, 0, 250, 0).toFixed(2));
    const selectedAstra = (payload.selectedAstra ?? '').slice(0, 32);

    // Skip no-op Firestore writes to conserve daily quota (with 20s keepalive heartbeat).
    if (!force && this.hasCreatedPlayerDoc && this.lastPublished) {
      const moved = Math.hypot(
        x - this.lastPublished.x,
        y - this.lastPublished.y,
        z - this.lastPublished.z
      );
      const turned = Math.abs(yaw - this.lastPublished.yaw);
      const heartbeatDue = nowMs - this.lastPublishMs >= HEARTBEAT_INTERVAL_MS;
      const changed =
        moved >= 0.12 ||
        turned >= 0.05 ||
        this.lastPublished.heroId !== hero.id ||
        this.lastPublished.name !== cleanName ||
        this.lastPublished.hp !== hp ||
        this.lastPublished.maxHp !== maxHp ||
        this.lastPublished.mountKind !== mountKind ||
        this.lastPublished.aiming !== payload.aiming ||
        this.lastPublished.sprint !== payload.sprint ||
        this.lastPublished.grounded !== payload.grounded ||
        this.lastPublished.selectedAstra !== selectedAstra;
      if (!changed && !heartbeatDue) {
        return;
      }
    }

    const roomId = this.snap.roomId;
    const playerId = user.uid;
    const playerRef = doc(db, 'onlineRooms', roomId, 'players', playerId);
    const docPath = `onlineRooms/${roomId}/players/${playerId}`;
    this.publishInFlight = true;
    this.lastPublishMs = nowMs;

    const opPromise = this.hasCreatedPlayerDoc
      ? updateDoc(playerRef, {
          name: cleanName,
          heroId: hero.id,
          accentHex: hero.accentHex,
          x,
          y,
          z,
          yaw,
          vx,
          vz,
          horizSpeed,
          grounded: Boolean(payload.grounded),
          sprint: Boolean(payload.sprint),
          aiming: Boolean(payload.aiming),
          mountKind,
          hp,
          maxHp,
          selectedAstra,
          updatedAt: serverTimestamp(),
        })
      : setDoc(playerRef, {
          playerId,
          uid: playerId,
          roomId,
          name: cleanName,
          heroId: hero.id,
          accentHex: hero.accentHex,
          x,
          y,
          z,
          yaw,
          vx,
          vz,
          horizSpeed,
          grounded: Boolean(payload.grounded),
          sprint: Boolean(payload.sprint),
          aiming: Boolean(payload.aiming),
          mountKind,
          hp,
          maxHp,
          selectedAstra,
          updatedAt: serverTimestamp(),
        });

    opPromise
      .then(() => {
        this.hasCreatedPlayerDoc = true;
        this.lastPublished = {
          x,
          y,
          z,
          yaw,
          heroId: hero.id,
          name: cleanName,
          hp,
          maxHp,
          mountKind,
          aiming: Boolean(payload.aiming),
          sprint: Boolean(payload.sprint),
          grounded: Boolean(payload.grounded),
          selectedAstra,
        };
      })
      .catch((err) => {
        // Retry as full create if document was removed externally.
        this.hasCreatedPlayerDoc = false;
        this.patch({ error: formatReadableError(err) });
        try {
          handleFirestoreError(err, OperationType.WRITE, docPath);
        } catch {
          // Structured error logged.
        }
      })
      .finally(() => {
        this.publishInFlight = false;
      });
  }

  public async leaveRoom(): Promise<void> {
    const roomId = this.snap.roomId;
    const isHost = this.snap.isHost;
    const user = auth.currentUser;

    this.teardownRoomListeners(true);

    if (!roomId || !user) return;
    try {
      await deleteDoc(doc(db, 'onlineRooms', roomId, 'players', user.uid));
    } catch {
      // Ignore cleanup failures if room already deleted or offline.
    }
    if (isHost) {
      try {
        await updateDoc(doc(db, 'onlineRooms', roomId), {
          status: 'CLOSED',
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore cleanup failures.
      }
    }
  }

  private teardownRoomListeners(resetState: boolean, reasonError?: string): void {
    if (this.unsubRoom) {
      this.unsubRoom();
      this.unsubRoom = null;
    }
    if (this.unsubPlayers) {
      this.unsubPlayers();
      this.unsubPlayers = null;
    }
    if (this.stalePruneTimer !== null) {
      window.clearInterval(this.stalePruneTimer);
      this.stalePruneTimer = null;
    }
    this.latestRemoteRawDocs = [];
    this.hasCreatedPlayerDoc = false;
    this.lastPublished = null;
    this.publishInFlight = false;

    if (resetState) {
      this.patch({
        active: false,
        connecting: false,
        isHost: false,
        roomId: null,
        roomCode: null,
        roomName: null,
        hostUid: null,
        players: [],
        error: reasonError ?? null,
      });
      this.remoteStateListeners.forEach((fn) => fn([], null));
    }
  }

  public dispose(): void {
    this.teardownRoomListeners(false);
    if (this.unsubAuth) {
      this.unsubAuth();
      this.unsubAuth = null;
    }
    this.listeners.clear();
    this.remoteStateListeners.clear();
  }

  private patch(partial: Partial<OnlineSessionSnapshot>): void {
    this.snap = { ...this.snap, ...partial };
    this.listeners.forEach((fn) => fn(this.snap));
  }
}
