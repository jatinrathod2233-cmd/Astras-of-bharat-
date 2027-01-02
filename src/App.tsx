import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ControlCustomizerModal } from './components/ControlCustomizerModal';
import {
  clampWheelCenter,
  getHoveredAstraFromPoint,
} from './components/DivyastraRadialWheel';
import { GameHUD } from './components/GameHUD';
import { HeroSwitcherModal, type CustomHeroUiStatus } from './components/HeroSwitcherModal';
import {
  LanLocalProfile,
  LanMultiplayerModal,
} from './components/LanMultiplayerModal';
import { OverlayModals } from './components/OverlayModals';
import {
  ASTRA_CONFIG,
  ASTRA_MAX_ENERGY,
  ASTRA_ORDER,
} from './engine/astraConfig';
import { HERO_PROFILES, normalizeHeroId } from './engine/heroProfiles';
import {
  LanMultiplayerClient,
  LanSessionSnapshot,
} from './engine/LanMultiplayerClient';
import {
  OnlineMultiplayerClient,
  type OnlineSessionSnapshot,
} from './engine/onlineMultiplayer';
import { OnlineMultiplayerModal } from './components/OnlineMultiplayerModal';
import { RamayanaWorldEngine } from './engine/RamayanaWorldEngine';
import { AstraInventoryUI } from './components/AstraInventoryUI';
import { BooksModal } from './components/BooksModal';
import { TrainingWeaponsUI } from './components/TrainingWeaponsUI';
import { HanumanSiddhiHUD } from './components/HanumanSiddhiHUD';
import { ViradhaMuktiHUD } from './components/ViradhaMuktiHUD';
import { MissionGuidanceHUD } from './components/MissionGuidanceHUD';
import { LanguageSelector } from './components/LanguageSelector';
import { WorldMapOverlay, type WorldMapLandmark } from './components/WorldMapOverlay';
import { BazaarShopModal } from './components/BazaarShopModal';
import { Coins, Store } from 'lucide-react';
const RigStudioApp = React.lazy(() =>
  import('./components/rigging/RigStudioApp').then((m) => ({ default: m.RigStudioApp }))
);
import { LanguageProvider, useLanguage } from './i18n/LanguageContext';
import {
  loadSelectedBookId,
  RAMAYANA_BOOK_BY_ID,
  saveSelectedBookId,
  type RamayanaBookId,
} from './shared/ramayanaBooks';
import {
  AstraId,
  AstraInventoryEntry,
  AstraPickupToast,
  HanumanSizeMode,
  NearbyAstraPickup,
  PlayableHeroId,
  PlayMode,
  QualityMode,
  TrainingWeaponId,
  WorldHudSnapshot,
} from './types/world';
import { soundEngine } from './utils/audio';
import {
  ControlId,
  ControlLayoutMap,
  getViewportDimensions,
  loadControlLayout,
  resolveControlOverlaps,
  saveControlLayout,
} from './utils/controlLayout';

const INITIAL_HUD: WorldHudSnapshot = {
  hp: 100,
  maxHp: 100,
  prana: 100,
  maxPrana: 100,
  energy: 100,
  maxEnergy: 100,
  staminaBoostSec: 0,
  cherryEatProgress: 0,
  karma: 0,
  wantedLevel: 0,
  inChariot: false,
  nearChariot: false,
  mountKind: 'NONE',
  nearMountLabel: null,
  nearMountFull: false,
  mountedSeatIndex: null,
  mountedPartnerName: null,
  mountedOccupantCount: 0,
  canSwitchSeat: false,
  nearThrone: false,
  onThrone: false,
  chariotSpeedKmh: 0,
  stealthActive: false,
  stealthSpotted: false,
  chakraCooldown: 0,
  chakraMaxCooldown: 10,
  districtName: 'Mahadev Sacred Courtyard',
  playerX: 0,
  playerZ: 14,
  playerYaw: 0,
  missionTitle: 'Ascend the Royal Simhasana',
  missionProgress: 0,
  missionTarget: 1,
  completedMissions: 0,
  totalMissions: 4,
  demonVillageDistanceM: 2500,
  autoDriveActive: false,
  ascensionActive: false,
  ascensionElapsed: 0,
  courtSeatedCount: 0,
  courtTotalCount: 16,
  promptHint: null,
  blips: [],
  webglError: null,
  assetsReady: false,
  assetProgress: 0,
  assetStage: 'Initializing realm...',
  qualityMode: 'AUTO',
  qualityTier: 'HIGH',
  fps: 60,
  targetFps: 60,
  resolutionScale: 1,
  hardwareBenchmark: null,
  selectedAstra: null,
  astraEnergy: ASTRA_MAX_ENERGY,
  maxAstraEnergy: ASTRA_MAX_ENERGY,
  astraCooldowns: {
    AGNEYASTRA: 0,
    VARUNASTRA: 0,
    VAYAVYASTRA: 0,
    NAGASTRA: 0,
    BRAHMASTRA: 0,
  },
  brahmastraAimReady: false,
  brahmastraSummoning: false,
  brahmaFlashAlpha: 0,
  brahmaFadeAlpha: 0,
  astraQuest: {
    astras: ASTRA_ORDER.map((id) => ({
      id,
      name: ASTRA_CONFIG[id].name,
      title: ASTRA_CONFIG[id].sanskritTitle,
      unlocked: false,
      story: ASTRA_CONFIG[id].journalStory,
      hint: ASTRA_CONFIG[id].journalHint,
    })),
    unlockedCount: 0,
    activeAstraId: null,
    objectiveTitle: 'Claim Agneyastra',
    objectiveDetail: 'Go directly to the Ruined Fire Temple near the eastern volcanoes and tap Claim.',
    objectiveDistanceM: 2562,
    challengeSubProgress: null,
    challengeTimerSec: null,
    underwaterBreath: null,
    brahmaTrialStage: 0,
    allCompleted: false,
  },
  astraUnlockPopup: null,
  enemySummonWarning: null,
  npcCaption: null,
  aimTarget: null,
  trainingWeapons: {
    ownedWeapons: [],
    equippedWeapon: null,
    nearbyWeapon: null,
  },
  hanumanSiddhi: {
    missionActive: false,
    missionStage: 1,
    missionTitle: 'Rescue of the 50 Captives',
    missionHint: '',
    rescuedCount: 0,
    totalCaptives: 50,
    carryingCount: 0,
    carryCap: 10,
    nearCaptivesCount: 0,
    gatesPassed: 0,
    totalGates: 3,
    bouldersSmashed: 0,
    totalBoulders: 3,
    animaUnlocked: false,
    mahimaUnlocked: false,
    mahimaLevel: 0,
    masterUnlocked: false,
    sizeMode: 'NORMAL',
    currentScale: 1,
    atDemonVillage: false,
  },
  missionGuide: null,
  showStoryIntro: false,
  activeHeroId: 'RAM',
  isFlying: false,
  isUnarmed: false,
  hanumanGadaState: 'HAND',
  heroAbilityCooldown: 0,
  heroAbilityMaxCooldown: HERO_PROFILES.RAM.specialCooldownSec,
  cameraPerspective: 'FIRST_PERSON',
};

const SHOW_FPS_STORAGE_KEY = 'astras_show_fps_v1';
const LAN_PROFILE_STORAGE_KEY = 'astras_lan_profile_v1';

function loadLanProfile(): LanLocalProfile {
  try {
    const raw = localStorage.getItem(LAN_PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LanLocalProfile>;
      if (parsed.playerName && parsed.heroId) {
        return {
          playerName: parsed.playerName,
          heroId: parsed.heroId,
        };
      }
    }
  } catch {
    // Ignore storage errors
  }
  return { playerName: 'Lord Ram', heroId: 'RAM' };
}

function tryLockLandscapeOrientation(): void {
  try {
    const orientation = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (orientation: string) => Promise<void> })
      | undefined;
    if (orientation && typeof orientation.lock === 'function') {
      void orientation.lock('landscape').catch(() => {
        // Ignore on desktop browsers or non-fullscreen contexts that disallow orientation.lock
      });
    }
  } catch {
    // Ignore unsupported Screen Orientation API
  }
}

export default function App() {
  return (
    <LanguageProvider>
      <AppInner />
    </LanguageProvider>
  );
}

function AppInner() {
  const { t } = useLanguage();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RamayanaWorldEngine | null>(null);
  const lanClientRef = useRef<LanMultiplayerClient | null>(null);
  if (!lanClientRef.current) {
    lanClientRef.current = new LanMultiplayerClient();
  }
  const onlineClientRef = useRef<OnlineMultiplayerClient | null>(null);
  if (!onlineClientRef.current) {
    onlineClientRef.current = new OnlineMultiplayerClient();
  }

  const [mode, setMode] = useState<PlayMode>('TITLE');
  const [hud, setHud] = useState<WorldHudSnapshot>(INITIAL_HUD);
  const [lanSession, setLanSession] = useState<LanSessionSnapshot>(() =>
    lanClientRef.current!.getSnapshot()
  );
  const [onlineSession, setOnlineSession] = useState<OnlineSessionSnapshot>(() =>
    onlineClientRef.current!.getSnapshot()
  );
  const [lanProfile, setLanProfile] = useState<LanLocalProfile>(() => loadLanProfile());
  const lanProfileRef = useRef<LanLocalProfile>(lanProfile);
  lanProfileRef.current = lanProfile;
  const [lanModalOpen, setLanModalOpen] = useState(false);
  const lanModalOpenRef = useRef(false);
  lanModalOpenRef.current = lanModalOpen;
  const [onlineModalOpen, setOnlineModalOpen] = useState(false);
  const onlineModalOpenRef = useRef(false);
  onlineModalOpenRef.current = onlineModalOpen;
  const [heroSwitcherOpen, setHeroSwitcherOpen] = useState(false);
  const heroSwitcherOpenRef = useRef(false);
  heroSwitcherOpenRef.current = heroSwitcherOpen;
  const [astraInventory, setAstraInventory] = useState<AstraInventoryEntry[]>([]);
  const [nearbyAstra, setNearbyAstra] = useState<NearbyAstraPickup | null>(null);
  const [astraToast, setAstraToast] = useState<AstraPickupToast | null>(null);
  const [astraBagOpen, setAstraBagOpen] = useState(false);
  const astraBagOpenRef = useRef(false);
  astraBagOpenRef.current = astraBagOpen;
  const [weaponDrawerOpen, setWeaponDrawerOpen] = useState(false);
  const [booksModalOpen, setBooksModalOpen] = useState(false);
  const [viradhaHintOpen, setViradhaHintOpen] = useState(false);
  const [worldMapOpen, setWorldMapOpen] = useState(false);
  const worldMapOpenRef = useRef(false);
  worldMapOpenRef.current = worldMapOpen;
  const [bazaarShopOpen, setBazaarShopOpen] = useState(false);
  const [villageViewActive, setVillageViewActive] = useState(false);
  const [villageViewLabel, setVillageViewLabel] = useState('Ayodhya Village');
  const [rigStudioOpen, setRigStudioOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.location.hash === '#rig-studio' ||
      new URLSearchParams(window.location.search).get('studio') === '1'
    );
  });
  const [customHero, setCustomHero] = useState<CustomHeroUiStatus | null>(null);
  const customHeroSourceRef = useRef<{ source: string | ArrayBuffer; name: string } | null>(null);
  const [selectedBookId, setSelectedBookId] = useState<RamayanaBookId>(() =>
    loadSelectedBookId()
  );
  const handleSelectBook = useCallback((id: RamayanaBookId) => {
    setSelectedBookId(id);
    saveSelectedBookId(id);
  }, []);
  const astraToastTimerRef = useRef<number | null>(null);
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [touchSprint, setTouchSprint] = useState(false);
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() =>
    getViewportDimensions()
  );
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const [controlLayout, setControlLayout] = useState<ControlLayoutMap>(() => {
    const vp = getViewportDimensions();
    return loadControlLayout(vp.w, vp.h);
  });
  const [customizingControls, setCustomizingControls] = useState(false);
  const customizingControlsRef = useRef(false);
  customizingControlsRef.current = customizingControls;
  const [moveControlsActive, setMoveControlsActive] = useState(false);
  const handleToggleMoveControls = useCallback(() => {
    setMoveControlsActive((prev) => !prev);
  }, []);
  const handleMoveControl = useCallback((id: ControlId, nx: number, ny: number) => {
    setControlLayout((prev) => {
      const vp = viewportRef.current;
      const updated: ControlLayoutMap = {
        ...prev,
        [id]: { ...prev[id], nx, ny },
      };
      const resolved = resolveControlOverlaps(updated, id, vp.w, vp.h);
      saveControlLayout(resolved);
      return resolved;
    });
  }, []);
  const [showPerfStats, setShowPerfStats] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SHOW_FPS_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  // Desktop Q-Wheel state
  const [desktopWheelOpen, setDesktopWheelOpen] = useState(false);
  const [desktopWheelCenter, setDesktopWheelCenter] = useState<{ x: number; y: number }>({
    x: 420,
    y: 320,
  });
  const [desktopHoveredAstra, setDesktopHoveredAstra] = useState<AstraId | null>(null);
  const desktopWheelOpenRef = useRef(false);
  const desktopWheelCenterRef = useRef<{ x: number; y: number }>({ x: 420, y: 320 });
  const desktopHoveredRef = useRef<AstraId | null>(null);
  const lastMouseRef = useRef<{ x: number; y: number } | null>(null);
  const hudRef = useRef<WorldHudSnapshot>(INITIAL_HUD);
  hudRef.current = hud;

  const { availableAstras, availableUnlockedCount } = useMemo(() => {
    const invIds = new Set(astraInventory.map((e) => e.id));
    const merged = hud.astraQuest.astras.map((a) =>
      a.unlocked || !invIds.has(a.id) ? a : { ...a, unlocked: true }
    );
    let count = 0;
    for (let i = 0; i < merged.length; i++) {
      if (merged[i].unlocked) count++;
    }
    return { availableAstras: merged, availableUnlockedCount: count };
  }, [hud.astraQuest.astras, astraInventory]);
  const availableAstrasRef = useRef(availableAstras);
  availableAstrasRef.current = availableAstras;
  const availableUnlockedCountRef = useRef(availableUnlockedCount);
  availableUnlockedCountRef.current = availableUnlockedCount;

  // Separate refs for keyboard vs virtual joystick so they blend cleanly
  const modeRef = useRef<PlayMode>('TITLE');
  modeRef.current = mode;
  const keyMoveRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const joyMoveRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const keysDownRef = useRef<Record<string, boolean>>({});
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const lookPointerRef = useRef<{
    id: number | null;
    lastX: number;
    lastY: number;
  }>({ id: null, lastX: 0, lastY: 0 });
  const tapStartRef = useRef<{
    id: number;
    x: number;
    y: number;
    timeMs: number;
  } | null>(null);
  const pinchDistRef = useRef<number | null>(null);

  const syncCombinedMovement = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (modeRef.current !== 'PLAYING') {
      engine.input.moveX = 0;
      engine.input.moveY = 0;
      return;
    }
    const j = joyMoveRef.current;
    const k = keyMoveRef.current;
    const activeJoy = Math.hypot(j.x, j.y) > 0.04;
    engine.input.moveX = activeJoy ? j.x : k.x;
    engine.input.moveY = activeJoy ? j.y : k.y;
  }, []);

  const resetAllInputs = useCallback(() => {
    keysDownRef.current = {};
    keyMoveRef.current = { x: 0, y: 0 };
    joyMoveRef.current = { x: 0, y: 0 };
    lookPointerRef.current = { id: null, lastX: 0, lastY: 0 };
    activePointersRef.current.clear();
    desktopWheelOpenRef.current = false;
    desktopHoveredRef.current = null;
    setDesktopWheelOpen(false);
    setDesktopHoveredAstra(null);
    setTouchSprint(false);
    engineRef.current?.clearInputs();
  }, []);

  // Always wipe lingering movement/action inputs when leaving PLAYING state or losing window focus
  useEffect(() => {
    try {
      const bridge = (
        window as unknown as { AndroidBridge?: { setGameMode?: (m: string) => void } }
      ).AndroidBridge;
      bridge?.setGameMode?.(mode);
    } catch {
      // Ignore outside native Android WebView
    }
    if (mode !== 'PLAYING') {
      resetAllInputs();
    } else {
      setLanModalOpen(false);
      setOnlineModalOpen(false);
    }
    if (mode !== 'PAUSED') {
      setCustomizingControls(false);
    }
  }, [mode, resetAllInputs]);

  // Keep custom control bounds synced to the full-screen landscape stage across device sizes
  useEffect(() => {
    tryLockLandscapeOrientation();
    const syncViewport = () => {
      const nextVp = getViewportDimensions(stageRef.current);
      setViewport(nextVp);
      setControlLayout(loadControlLayout(nextVp.w, nextVp.h));
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && stageRef.current) {
      ro = new ResizeObserver(() => {
        const nextVp = getViewportDimensions(stageRef.current);
        setViewport(nextVp);
        setControlLayout(loadControlLayout(nextVp.w, nextVp.h));
      });
      ro.observe(stageRef.current);
    }
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
    };
  }, []);

  useEffect(() => {
    const onBlur = () => resetAllInputs();
    const onVisibility = () => {
      if (document.hidden) resetAllInputs();
    };
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [resetAllInputs]);

  // Subscribe to offline Wi-Fi Hotspot LAN client state
  useEffect(() => {
    const client = lanClientRef.current;
    if (!client) return;
    const unsub = client.subscribe((snap) => setLanSession(snap));
    return () => {
      unsub();
      client.dispose();
    };
  }, []);

  // Subscribe to Firebase Online Multiplayer client state
  useEffect(() => {
    const client = onlineClientRef.current;
    if (!client) return;
    const unsub = client.subscribe((snap) => setOnlineSession(snap));
    const onUnload = () => {
      void client.leaveRoom();
    };
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      unsub();
    };
  }, []);

  // Initialize Three.js Open World once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let engine: RamayanaWorldEngine | null = null;
    try {
      engine = new RamayanaWorldEngine(container, {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onModeChange: (nextMode) => setMode(nextMode),
        onNearbyAstraChange: (nearby) => setNearbyAstra(nearby),
        onAstraInventoryChange: (entries) => setAstraInventory(entries),
        onAstraPickupToast: (toast) => {
          setAstraToast(toast);
          if (astraToastTimerRef.current !== null) {
            window.clearTimeout(astraToastTimerRef.current);
          }
          astraToastTimerRef.current = window.setTimeout(() => {
            setAstraToast(null);
            astraToastTimerRef.current = null;
          }, 2800);
        },
      });
    } catch {
      setHud((prev) => ({
        ...prev,
        assetsReady: true,
        webglError:
          'WebGL graphics context was blocked by the browser after a reset. Please reload this tab (or open in a new tab) to resume 3D graphics.',
      }));
      return;
    }

    engineRef.current = engine;
    if (lanClientRef.current) {
      engine.setMultiplayerClient(
        lanClientRef.current,
        lanProfileRef.current.playerName,
        lanProfileRef.current.heroId
      );
    }
    if (onlineClientRef.current) {
      engine.setOnlineMultiplayerClient(
        onlineClientRef.current,
        lanProfileRef.current.playerName,
        lanProfileRef.current.heroId
      );
    }
    (window as unknown as { __ramayanaEngine?: RamayanaWorldEngine }).__ramayanaEngine = engine;

    return () => {
      if (astraToastTimerRef.current !== null) {
        window.clearTimeout(astraToastTimerRef.current);
        astraToastTimerRef.current = null;
      }
      (window as unknown as { __ramayanaEngine?: RamayanaWorldEngine }).__ramayanaEngine = undefined;
      engine?.setOnlineMultiplayerClient(null);
      engine?.setMultiplayerClient(null);
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  // Keep engine's local multiplayer identity synced when profile changes
  useEffect(() => {
    try {
      localStorage.setItem(LAN_PROFILE_STORAGE_KEY, JSON.stringify(lanProfile));
    } catch {
      // Ignore storage errors
    }
    if (engineRef.current && lanClientRef.current) {
      engineRef.current.setMultiplayerClient(
        lanClientRef.current,
        lanProfile.playerName,
        lanProfile.heroId
      );
    }
    if (engineRef.current && onlineClientRef.current) {
      engineRef.current.setOnlineMultiplayerClient(
        onlineClientRef.current,
        lanProfile.playerName,
        lanProfile.heroId
      );
    }
  }, [lanProfile]);

  // Unlock mobile Web Audio & speechSynthesis synchronously on the very first user tap
  useEffect(() => {
    const unlock = () => {
      soundEngine.unlockFromUserGesture();
    };
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('touchstart', unlock, { capture: true, passive: true });
    window.addEventListener('click', unlock, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock, { capture: true });
      window.removeEventListener('touchstart', unlock, { capture: true });
      window.removeEventListener('click', unlock, { capture: true });
    };
  }, []);

  // Mouse wheel zooms the 360° 3D orbit camera; prevent browser pinch-zoom/scroll bounce
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (modeRef.current === 'PLAYING' && engineRef.current) {
        engineRef.current.adjustCameraZoom(Math.sign(e.deltaY) * 0.14);
      }
    };
    const preventTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 1 || modeRef.current === 'PLAYING') {
        e.preventDefault();
      }
    };
    container.addEventListener('wheel', handleWheel, { passive: false });
    container.addEventListener('touchmove', preventTouchMove, { passive: false });
    return () => {
      container.removeEventListener('wheel', handleWheel);
      container.removeEventListener('touchmove', preventTouchMove);
    };
  }, []);

  // Keyboard bindings
  useEffect(() => {
    const recomputeKeyVector = () => {
      if (modeRef.current !== 'PLAYING') {
        keyMoveRef.current = { x: 0, y: 0 };
        if (engineRef.current) engineRef.current.input.sprint = false;
        syncCombinedMovement();
        return;
      }
      const kd = keysDownRef.current;
      let kx = 0;
      let ky = 0;
      if (kd['KeyA'] || kd['ArrowLeft']) kx -= 1;
      if (kd['KeyD'] || kd['ArrowRight']) kx += 1;
      if (kd['KeyW'] || kd['ArrowUp']) ky += 1;
      if (kd['KeyS'] || kd['ArrowDown']) ky -= 1;
      keyMoveRef.current = { x: kx, y: ky };

      if (engineRef.current) {
        engineRef.current.input.sprint =
          Boolean(kd['ShiftLeft'] || kd['ShiftRight']) || touchSprint;
      }
      syncCombinedMovement();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;

      if (e.code === 'Escape') {
        if (worldMapOpenRef.current) {
          e.preventDefault();
          e.stopPropagation();
          setWorldMapOpen(false);
          return;
        }
        if (astraBagOpenRef.current) {
          setAstraBagOpen(false);
          return;
        }
        if (heroSwitcherOpenRef.current) {
          setHeroSwitcherOpen(false);
          return;
        }
        if (lanModalOpenRef.current) {
          setLanModalOpen(false);
          return;
        }
        if (customizingControlsRef.current) {
          setCustomizingControls(false);
          return;
        }
        setMode((curr) => {
          const next =
            curr === 'PLAYING'
              ? 'PAUSED'
              : curr === 'PAUSED'
              ? 'PLAYING'
              : curr;
          engine.setMode(next);
          return next;
        });
        return;
      }

      if (e.code === 'KeyH' && !e.repeat && hudRef.current.assetsReady) {
        setHeroSwitcherOpen((prev) => !prev);
        return;
      }

      if (modeRef.current !== 'PLAYING' || heroSwitcherOpenRef.current || worldMapOpenRef.current) return;

      keysDownRef.current[e.code] = true;
      recomputeKeyVector();

      if (e.code === 'Space') {
        engine.input.jumpPressed = true;
      } else if (e.code === 'KeyF') {
        engine.input.fireHeld = true;
      } else if (e.code === 'KeyR') {
        engine.input.astraPressed = true;
      } else if (e.code === 'KeyX') {
        if (hudRef.current.viradhaMukti?.phase === 'BOSS_FIGHT') {
          engine.triggerViradhaBossMove('DHAKKA');
        } else {
          engine.input.shootAstraPressed = true;
        }
      } else if (e.code === 'KeyQ' && !e.repeat) {
        const snapshot = hudRef.current;
        if (availableUnlockedCountRef.current > 0) {
          const vp = viewportRef.current;
          const bounds = stageRef.current?.getBoundingClientRect();
          const anchor = lastMouseRef.current
            ? {
                x: bounds ? lastMouseRef.current.x - bounds.left : lastMouseRef.current.x,
                y: bounds ? lastMouseRef.current.y - bounds.top : lastMouseRef.current.y,
              }
            : {
                x: vp.w * 0.5,
                y: vp.h * 0.5,
              };
          const clamped = clampWheelCenter(anchor.x, anchor.y, vp.w, vp.h);
          desktopWheelCenterRef.current = clamped;
          desktopWheelOpenRef.current = true;
          desktopHoveredRef.current = snapshot.selectedAstra;
          setDesktopWheelCenter(clamped);
          setDesktopHoveredAstra(snapshot.selectedAstra);
          setDesktopWheelOpen(true);
        }
      } else if (
        e.code === 'Digit1' ||
        e.code === 'Digit2' ||
        e.code === 'Digit3' ||
        e.code === 'Digit4' ||
        e.code === 'Digit5'
      ) {
        const idx = Number(e.code.replace('Digit', '')) - 1;
        const candidateId = ASTRA_ORDER[idx];
        const entry = availableAstrasRef.current.find((a) => a.id === candidateId);
        if (entry?.unlocked) {
          engine.selectAstra(candidateId);
        }
      } else if (e.code === 'KeyE') {
        engine.input.interactPressed = true;
      } else if (e.code === 'KeyG' && !e.repeat) {
        engine.input.switchSeatPressed = true;
      } else if (e.code === 'KeyV') {
        engine.input.autoDriveTogglePressed = true;
      } else if (e.code === 'KeyC') {
        engine.input.stealthTogglePressed = true;
      } else if (e.code === 'KeyB' && !e.repeat) {
        engine.input.heroSpecialPressed = true;
      } else if (e.code === 'KeyU' && !e.repeat) {
        engine.input.flyTogglePressed = true;
      } else if (e.code === 'KeyK' && !e.repeat) {
        engine.toggleCameraPerspective();
      } else if (e.code === 'KeyZ' && !e.repeat) {
        engine.setHanumanSizeMode('ANIMA');
      } else if (e.code === 'KeyM' && !e.repeat) {
        engine.setHanumanSizeMode('MAHIMA');
      } else if (e.code === 'KeyN' && !e.repeat) {
        engine.setHanumanSizeMode('NORMAL');
      } else if (e.code === 'KeyT' && !e.repeat) {
        soundEngine.unlockFromUserGesture();
        engine.talkToNearestNpc();
      } else if (e.code === 'KeyL' && !e.repeat) {
        engine.toggleSit();
      } else if (e.code === 'KeyP' && !e.repeat) {
        engine.toggleUnarmedPunchMode();
      } else if (e.code === 'KeyY' && !e.repeat) {
        engine.triggerHanumanGadaRecallOrSend();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysDownRef.current[e.code] = false;
      recomputeKeyVector();
      if (e.code === 'KeyF' && engineRef.current) {
        engineRef.current.input.fireHeld = false;
      } else if (e.code === 'KeyQ' && desktopWheelOpenRef.current) {
        const picked = desktopHoveredRef.current;
        desktopWheelOpenRef.current = false;
        desktopHoveredRef.current = null;
        setDesktopWheelOpen(false);
        setDesktopHoveredAstra(null);
        if (picked && engineRef.current) {
          engineRef.current.selectAstra(picked);
        }
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      lastMouseRef.current = { x: e.clientX, y: e.clientY };
      if (!desktopWheelOpenRef.current) return;
      const bounds = stageRef.current?.getBoundingClientRect();
      const localX = bounds ? e.clientX - bounds.left : e.clientX;
      const localY = bounds ? e.clientY - bounds.top : e.clientY;
      const next = getHoveredAstraFromPoint(
        desktopWheelCenterRef.current.x,
        desktopWheelCenterRef.current.y,
        localX,
        localY,
        availableAstrasRef.current
      );
      if (next !== desktopHoveredRef.current) {
        desktopHoveredRef.current = next;
        setDesktopHoveredAstra(next);
        if (next) {
          soundEngine.playWheelTick();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousemove', onMouseMove);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
    };
  }, [syncCombinedMovement, touchSprint]);

  // Full 360° 3D camera drag & 2-finger pinch zoom on the canvas
  const handleCanvasPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (modeRef.current !== 'PLAYING') return;
    soundEngine.unlockFromUserGesture();
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);

    if (activePointersRef.current.size === 1) {
      pinchDistRef.current = null;
      lookPointerRef.current = {
        id: e.pointerId,
        lastX: e.clientX,
        lastY: e.clientY,
      };
      tapStartRef.current = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        timeMs: performance.now(),
      };
    } else if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      pinchDistRef.current = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      lookPointerRef.current.id = null;
      tapStartRef.current = null;
    } else {
      lookPointerRef.current.id = null;
      tapStartRef.current = null;
    }
  }, []);

  const handleCanvasPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const ptr = activePointersRef.current.get(e.pointerId);
    if (!ptr) return;
    ptr.x = e.clientX;
    ptr.y = e.clientY;

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pinchDistRef.current !== null && engineRef.current) {
        const delta = pinchDistRef.current - dist;
        if (Math.abs(delta) > 1.5) {
          engineRef.current.adjustCameraZoom(delta * 0.006);
        }
      }
      pinchDistRef.current = dist;
      return;
    }

    if (activePointersRef.current.size !== 1 || lookPointerRef.current.id !== e.pointerId) return;
    const dx = e.clientX - lookPointerRef.current.lastX;
    const dy = e.clientY - lookPointerRef.current.lastY;
    lookPointerRef.current.lastX = e.clientX;
    lookPointerRef.current.lastY = e.clientY;
    if (engineRef.current) {
      engineRef.current.input.cameraDeltaX += dx;
      engineRef.current.input.cameraDeltaY += dy;
    }
  }, []);

  const handleCanvasPointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const tap = tapStartRef.current;
    if (
      e.type === 'pointerup' &&
      modeRef.current === 'PLAYING' &&
      !astraBagOpenRef.current &&
      tap &&
      tap.id === e.pointerId
    ) {
      const drift = Math.hypot(e.clientX - tap.x, e.clientY - tap.y);
      const elapsedMs = performance.now() - tap.timeMs;
      if (drift < 18 && elapsedMs < 420) {
        engineRef.current?.tryTapAstraPickup(e.clientX, e.clientY);
      }
    }
    if (tap && tap.id === e.pointerId) {
      tapStartRef.current = null;
    }
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchDistRef.current = null;
    }
    if (lookPointerRef.current.id === e.pointerId) {
      lookPointerRef.current.id = null;
    }
    if (activePointersRef.current.size === 1) {
      const first = activePointersRef.current.entries().next().value;
      if (first) {
        lookPointerRef.current = { id: first[0], lastX: first[1].x, lastY: first[1].y };
      }
    }
  }, []);

  const handleJoystickMove = useCallback(
    (x: number, y: number) => {
      joyMoveRef.current.x = x;
      joyMoveRef.current.y = y;
      syncCombinedMovement();
    },
    [syncCombinedMovement]
  );

  const handleToggleSprint = useCallback(() => {
    setTouchSprint((prev) => {
      const next = !prev;
      if (engineRef.current) {
        engineRef.current.input.sprint = next;
      }
      return next;
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted(soundEngine.toggleMute());
  }, []);

  const handlePause = useCallback(() => engineRef.current?.setMode('PAUSED'), []);
  const handleFireStart = useCallback(() => {
    if (engineRef.current) engineRef.current.input.fireHeld = true;
  }, []);
  const handleFireEnd = useCallback(() => {
    if (engineRef.current) engineRef.current.input.fireHeld = false;
  }, []);
  const handleAstra = useCallback(() => {
    if (engineRef.current) engineRef.current.input.astraPressed = true;
  }, []);
  const handleSelectAstra = useCallback((id: AstraId) => {
    engineRef.current?.selectAstra(id);
  }, []);
  const handleShootAstra = useCallback(() => {
    if (engineRef.current) engineRef.current.input.shootAstraPressed = true;
  }, []);
  const handleOpenAstraBag = useCallback(() => {
    setAstraBagOpen(true);
  }, []);
  const handleShootInventoryAstra = useCallback((id: AstraId) => {
    engineRef.current?.equipAndShootAstra(id);
    setAstraBagOpen(false);
  }, []);
  const handleDismissStoryIntro = useCallback(() => {
    engineRef.current?.dismissStoryIntro();
  }, []);
  const handleDismissUnlockPopup = useCallback(() => {
    engineRef.current?.dismissUnlockPopup();
  }, []);
  const handleJump = useCallback(() => {
    if (engineRef.current) engineRef.current.input.jumpPressed = true;
  }, []);
  const handleInteract = useCallback(() => {
    if (engineRef.current) engineRef.current.input.interactPressed = true;
  }, []);
  const handleSwitchSeat = useCallback(() => {
    if (engineRef.current) engineRef.current.input.switchSeatPressed = true;
  }, []);
  const handleToggleStealth = useCallback(() => {
    if (engineRef.current) engineRef.current.input.stealthTogglePressed = true;
  }, []);
  const handleToggleAutoDrive = useCallback(() => {
    if (engineRef.current) engineRef.current.input.autoDriveTogglePressed = true;
  }, []);
  const handleHeroSpecial = useCallback(() => {
    if (engineRef.current) engineRef.current.input.heroSpecialPressed = true;
  }, []);
  const handleToggleFly = useCallback(() => {
    if (engineRef.current) engineRef.current.input.flyTogglePressed = true;
  }, []);
  const handleToggleCameraPerspective = useCallback(() => {
    engineRef.current?.toggleCameraPerspective();
  }, []);
  const handleTapTalkNpc = useCallback(() => {
    soundEngine.unlockFromUserGesture();
    engineRef.current?.talkToNearestNpc();
  }, []);
  const handleToggleSit = useCallback(() => {
    engineRef.current?.toggleSit();
  }, []);
  const handleTogglePunch = useCallback(() => {
    soundEngine.unlockFromUserGesture();
    engineRef.current?.toggleUnarmedPunchMode();
  }, []);
  const handleRecallGada = useCallback(() => {
    soundEngine.unlockFromUserGesture();
    engineRef.current?.triggerHanumanGadaRecallOrSend();
  }, []);
  const handleSelectHero = useCallback((heroId: PlayableHeroId) => {
    const normalized = normalizeHeroId(heroId);
    engineRef.current?.setActiveHero(normalized);
    setLanProfile((prev) => ({
      ...prev,
      heroId: normalized,
    }));
    setHeroSwitcherOpen(false);
  }, []);

  const handleStartGame = useCallback(() => {
    if (!engineRef.current) return;
    tryLockLandscapeOrientation();
    resetAllInputs();
    soundEngine.playMissionChime();
    engineRef.current.setMode('PLAYING');
  }, [resetAllInputs]);

  const handleResume = useCallback(() => {
    resetAllInputs();
    engineRef.current?.setMode('PLAYING');
  }, [resetAllInputs]);

  const handleQuickStartOnline = useCallback(() => {
    const client = onlineClientRef.current;
    if (!client) return;
    void (async () => {
      const ok = await client.quickStartOnline(
        lanProfileRef.current.playerName,
        lanProfileRef.current.heroId
      );
      if (ok) {
        setOnlineModalOpen(false);
        if (modeRef.current === 'PAUSED') {
          handleResume();
        } else {
          handleStartGame();
        }
      } else {
        setOnlineModalOpen(true);
      }
    })();
  }, [handleResume, handleStartGame]);

  const handleRevive = useCallback(() => {
    resetAllInputs();
    engineRef.current?.reviveAtPalace();
  }, [resetAllInputs]);

  const handleRestart = useCallback(() => {
    resetAllInputs();
    engineRef.current?.resetWorldEntities();
    engineRef.current?.setMode('PLAYING');
  }, [resetAllInputs]);

  const handleChangeQualityMode = useCallback((nextQuality: QualityMode) => {
    engineRef.current?.setQualityMode(nextQuality);
  }, []);

  const handleRerunBenchmark = useCallback(() => {
    void engineRef.current?.rerunHardwareBenchmark();
  }, []);

  const handleTogglePerfStats = useCallback(() => {
    setShowPerfStats((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SHOW_FPS_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const handleOpenRigStudio = useCallback(() => {
    resetAllInputs();
    if (modeRef.current === 'PLAYING') {
      engineRef.current?.setMode('PAUSED');
    }
    setRigStudioOpen(true);
    try {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#rig-studio`);
    } catch {
      // Ignore history restrictions
    }
  }, [resetAllInputs]);

  const handleCloseRigStudio = useCallback(() => {
    setRigStudioOpen(false);
    try {
      if (window.location.hash === '#rig-studio') {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
      }
    } catch {
      // Ignore history restrictions
    }
  }, []);

  const runAutoRigHero = useCallback(
    async (
      source: string | File | ArrayBuffer,
      name: string,
      opts?: { flipFacing?: boolean; showSkeleton?: boolean }
    ) => {
      const engine = engineRef.current;
      if (!engine) return;
      const flipFacing = opts?.flipFacing ?? false;
      const showSkeleton = opts?.showSkeleton ?? false;
      setCustomHero((prev) => ({
        active: Boolean(prev?.active),
        name,
        showSkeleton,
        flipFacing,
        loading: true,
        error: null,
      }));
      try {
        // Store reusable source copy so Flip 180° can re-rig cleanly
        let stored: string | ArrayBuffer;
        if (source instanceof File) {
          stored = await source.arrayBuffer();
        } else if (source instanceof ArrayBuffer) {
          stored = source.slice(0);
        } else {
          stored = source;
        }
        customHeroSourceRef.current = { source: stored, name };
        const lm = await engine.applyCustomAutoRiggedHero(
          stored instanceof ArrayBuffer ? stored.slice(0) : stored,
          name,
          { flipFacing, showSkeleton }
        );
        setCustomHero({
          active: true,
          name,
          showSkeleton,
          flipFacing,
          boneCount: lm.boneCount,
          loading: false,
          error: null,
        });
      } catch (err) {
        setCustomHero((prev) => ({
          active: Boolean(prev?.active),
          name: prev?.name ?? name,
          showSkeleton: prev?.showSkeleton ?? false,
          flipFacing: prev?.flipFacing ?? false,
          loading: false,
          error: err instanceof Error ? err.message : 'Could not auto-rig this 3D model.',
        }));
      }
    },
    []
  );

  const handleUploadCustomHero = useCallback(
    (file: File) => {
      const cleanName = file.name.replace(/\.(glb|gltf)$/i, '');
      void runAutoRigHero(file, cleanName, { showSkeleton: false, flipFacing: false });
    },
    [runAutoRigHero]
  );

  const handleQuickTestViradha = useCallback(() => {
    void runAutoRigHero('/models/viradha.glb', 'Viradha (Auto-Rigged)', {
      showSkeleton: true,
      flipFacing: false,
    });
  }, [runAutoRigHero]);

  const handleToggleCustomSkeleton = useCallback((visible: boolean) => {
    engineRef.current?.setCustomHeroSkeletonVisible(visible);
    setCustomHero((prev) => (prev ? { ...prev, showSkeleton: visible } : prev));
  }, []);

  const handleFlipCustomFacing = useCallback(() => {
    const saved = customHeroSourceRef.current;
    if (!saved) return;
    const nextFlip = !(customHero?.flipFacing ?? false);
    const keepSkel = customHero?.showSkeleton ?? false;
    void runAutoRigHero(saved.source, saved.name, {
      flipFacing: nextFlip,
      showSkeleton: keepSkel,
    });
  }, [customHero, runAutoRigHero]);

  const handleClearCustomHero = useCallback(() => {
    engineRef.current?.clearCustomAutoRiggedHero();
    customHeroSourceRef.current = null;
    setCustomHero(null);
  }, []);

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#07090D] select-none">
      <div
        ref={stageRef}
        className="relative h-full w-full overflow-hidden bg-[#0D1016] select-none"
      >
        {/* Dedicated Three.js WebGL Mount Container */}
        <div
          ref={mountRef}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerCancel={handleCanvasPointerUp}
          style={{ touchAction: 'none' }}
          className="absolute inset-0 z-0 h-full w-full"
        />

        {/* Active Open-World HUD & Touchscreen Controls */}
        {mode === 'PLAYING' && (
          <GameHUD
            hud={hud}
            astraInventory={astraInventory}
            muted={muted}
            sprintActive={touchSprint}
            showPerfStats={showPerfStats}
            lanSession={lanSession}
            desktopWheelOpen={desktopWheelOpen}
            desktopWheelCenter={desktopWheelCenter}
            desktopHoveredAstra={desktopHoveredAstra}
            controlLayout={controlLayout}
            viewport={viewport}
            stageRef={stageRef}
            moveControlsActive={moveControlsActive}
            onToggleMoveControls={handleToggleMoveControls}
            onMoveControl={handleMoveControl}
            onToggleMute={handleToggleMute}
            onPause={handlePause}
            onJoystickMove={handleJoystickMove}
            onFireStart={handleFireStart}
            onFireEnd={handleFireEnd}
            onAstra={handleAstra}
            onSelectAstra={handleSelectAstra}
            onShootAstra={handleShootAstra}
            onOpenAstraBag={handleOpenAstraBag}
            onOpenHeroSwitcher={() => setHeroSwitcherOpen(true)}
            onHeroSpecial={handleHeroSpecial}
            onToggleFly={handleToggleFly}
            onJump={handleJump}
            onToggleSprint={handleToggleSprint}
            onInteract={handleInteract}
            onSwitchSeat={handleSwitchSeat}
            onToggleStealth={handleToggleStealth}
            onToggleAutoDrive={handleToggleAutoDrive}
            onToggleCameraPerspective={handleToggleCameraPerspective}
            onTapTalkNpc={handleTapTalkNpc}
            onToggleSit={handleToggleSit}
            onOpenMap={() => setWorldMapOpen(true)}
            showMissionHintToggle={Boolean(
              hud.viradhaMukti &&
                (hud.viradhaMukti.phase === 'GO_TO_VILLAGE' ||
                  hud.viradhaMukti.phase === 'CLEAR_GUARDS' ||
                  hud.viradhaMukti.phase === 'BOSS_FIGHT' ||
                  (hud.viradhaMukti.phase === 'COMPLETE' && hud.viradhaMukti.inRishiVillage))
            )}
            missionHintOpen={viradhaHintOpen}
            onToggleMissionHint={() => setViradhaHintOpen((prev) => !prev)}
            onTogglePunch={handleTogglePunch}
            onRecallGada={handleRecallGada}
          />
        )}

        {/* Full-Screen Interactive World Map Overlay (click circular mini-map to expand) */}
        {mode === 'PLAYING' && (
          <WorldMapOverlay
            open={worldMapOpen}
            playerX={hud.playerX}
            playerZ={hud.playerZ}
            playerYaw={hud.playerYaw}
            blips={hud.blips}
            villageViewActive={villageViewActive}
            onClose={() => setWorldMapOpen(false)}
            onFocusLandmark={(lm: WorldMapLandmark) => {
              engineRef.current?.enterVillageView(lm.x, lm.z);
              setVillageViewLabel(lm.label);
              setVillageViewActive(true);
              setWorldMapOpen(false);
            }}
            onExitVillageView={() => {
              engineRef.current?.exitVillageView();
              setVillageViewActive(false);
            }}
          />
        )}

        {/* Floating Village View Return Bar when viewing an elevated landmark overview */}
        {mode === 'PLAYING' && villageViewActive && !worldMapOpen && (
          <div className="pointer-events-auto absolute bottom-5 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 rounded-lg border border-amber-300/55 bg-[#0D111A]/90 px-3.5 py-2 shadow-xl">
            <span className="text-xs font-semibold text-amber-200">
              Viewing: {villageViewLabel}
            </span>
            <button
              type="button"
              onClick={() => setWorldMapOpen(true)}
              className="rounded-md border border-amber-300/40 bg-amber-400/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-400/25 cursor-pointer"
            >
              World Map
            </button>
            <button
              type="button"
              onClick={() => {
                engineRef.current?.exitVillageView();
                setVillageViewActive(false);
              }}
              className="rounded-md bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-[#14110A] hover:bg-amber-300 cursor-pointer"
            >
              Return to Hero
            </button>
          </div>
        )}

        {/* Subtle Gold Mudra Balance (tucked cleanly under top-right bar) */}
        {mode === 'PLAYING' && !worldMapOpen && (
          <div
            aria-label={`Gold Mudras: ${hud.goldMudras ?? 120}`}
            className="pointer-events-auto fixed top-[48px] right-2.5 z-20 flex h-6 items-center gap-1 rounded border border-amber-200/20 bg-[#0D1016]/55 px-1.5 opacity-65 hover:opacity-100 transition-opacity"
          >
            <Coins className="h-2.5 w-2.5 text-amber-300/80 shrink-0" aria-hidden="true" />
            <span className="font-mono-tabular text-[9.5px] font-medium text-amber-100/90">
              {hud.goldMudras ?? 120}
            </span>
          </div>
        )}

        {/* Proximity Bazaar Shop Button (bottom-center so it never collides with HUD buttons) */}
        {mode === 'PLAYING' &&
          !worldMapOpen &&
          hud.nearBazaarShopId &&
          hud.nearBazaarShopTitle &&
          !bazaarShopOpen && (
            <div className="pointer-events-none fixed bottom-[106px] sm:bottom-[86px] left-1/2 -translate-x-1/2 z-20">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setBazaarShopOpen(true);
                }}
                className="pointer-events-auto flex items-center gap-1.5 rounded-md border border-amber-300/75 bg-amber-400 px-3 py-1.5 text-[11px] font-bold text-[#14110A] shadow-lg hover:bg-amber-300 cursor-pointer whitespace-nowrap"
              >
                <Store className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {hud.nearBazaarShopTitle} Shop
              </button>
            </div>
          )}

        {/* Ayodhya Bazaar Gold Mudra Buy / Sell / Eat Modal */}
        {mode === 'PLAYING' && (
          <BazaarShopModal
            open={bazaarShopOpen}
            shopId={hud.nearBazaarShopId ?? null}
            goldMudras={hud.goldMudras ?? 120}
            inventory={hud.bazaarInventory ?? {}}
            onClose={() => setBazaarShopOpen(false)}
            onBuyItem={(item) => engineRef.current?.buyBazaarItem(item)}
            onSellItem={(item) => engineRef.current?.sellBazaarItem(item)}
            onEatItem={(item) => engineRef.current?.eatBazaarItem(item)}
          />
        )}

        {/* Proximity Touch Pickup Prompt, Confirmation Toast & Isolated Astra Bag */}
        {mode === 'PLAYING' && (
          <AstraInventoryUI
            inventory={astraInventory}
            nearbyAstra={nearbyAstra}
            toast={astraToast}
            bagOpen={astraBagOpen}
            hasBottomPrompt={Boolean(hud.promptHint)}
            selectedAstra={hud.selectedAstra}
            onToggleBag={() => setAstraBagOpen((prev) => !prev)}
            onCloseBag={() => setAstraBagOpen(false)}
            onTapCollectPrompt={() => {
              engineRef.current?.collectNearbyAstra();
            }}
            onClearInventory={() => {
              engineRef.current?.clearAstraInventory();
            }}
            onEquipAstra={handleSelectAstra}
            onShootAstra={handleShootInventoryAstra}
          />
        )}

        {/* Training Zone Pickupable & Universal Selectable Weapons UI */}
        {mode === 'PLAYING' && (
          <TrainingWeaponsUI
            activeHeroId={hud.activeHeroId}
            state={hud.trainingWeapons}
            drawerOpen={weaponDrawerOpen}
            hasBottomPrompt={Boolean(hud.promptHint)}
            onToggleDrawer={() => setWeaponDrawerOpen((prev) => !prev)}
            onCloseDrawer={() => setWeaponDrawerOpen(false)}
            onPickupNearby={() => engineRef.current?.pickupNearbyTrainingWeapon()}
            onSelectWeapon={(id: TrainingWeaponId | null) =>
              engineRef.current?.selectTrainingWeapon(id)
            }
          />
        )}

        {/* Compact In-Game Books of Ramayana Quick Button */}
        {mode === 'PLAYING' && (
          <div className="pointer-events-auto absolute top-[146px] right-2.5 z-20 flex flex-col items-end">
            <button
              type="button"
              onClick={() => setBooksModalOpen(true)}
              aria-label={t.booksTitle}
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-amber-300/35 bg-[#0D1016]/85 px-2 text-[10px] font-semibold text-[#F7F1E3] hover:border-amber-300/75 whitespace-nowrap cursor-pointer transition-colors"
            >
              <span className="font-display text-[10px] font-bold text-amber-300">
                {RAMAYANA_BOOK_BY_ID[selectedBookId].romanNumeral}
              </span>
              <span>{t.books}</span>
            </button>
          </div>
        )}

        {/* Compact In-Game Multi-Language Switcher (EN / HI / GU / SA / ZH) */}
        {mode === 'PLAYING' && (
          <div className="pointer-events-auto absolute top-[180px] right-2.5 z-30">
            <LanguageSelector variant="compact-dropdown" />
          </div>
        )}

        {/* Full Pathfinding Compass Arrow & Destination Arrival Action Instructions */}
        {mode === 'PLAYING' && (
          <MissionGuidanceHUD
            guide={hud.missionGuide}
            hideTopCompass={hud.hanumanSiddhi.missionActive}
            onQuickTravelToGuide={() =>
              engineRef.current?.quickTravelToActiveGuide()
            }
            onDismissGuide={() => engineRef.current?.dismissMissionGuide()}
            onLiftCaptives={() => engineRef.current?.liftNearbyCaptives()}
            onSetSizeMode={(sizeMode: HanumanSizeMode) =>
              engineRef.current?.setHanumanSizeMode(sizeMode)
            }
            onInteract={handleInteract}
          />
        )}

        {/* Sundara Kanda: Hanuman 50-NPC Rescue & Anima/Mahima Siddhi HUD */}
        {mode === 'PLAYING' && (
          <HanumanSiddhiHUD
            activeHeroId={hud.activeHeroId}
            state={hud.hanumanSiddhi}
            hasBottomPrompt={Boolean(hud.promptHint || hud.trainingWeapons.nearbyWeapon)}
            onSetSizeMode={(sizeMode: HanumanSizeMode) =>
              engineRef.current?.setHanumanSizeMode(sizeMode)
            }
            onLiftCaptives={() => engineRef.current?.liftNearbyCaptives()}
            onQuickTravel={(dest) =>
              engineRef.current?.teleportForRescueMission(dest)
            }
            onResetMission={() =>
              engineRef.current?.resetSundaraRescueMission()
            }
          />
        )}

        {/* Aranya Kanda: Rishi Village & Viradha Mukti Boss Fight / Lord Brahma / Burial Finisher HUD */}
        {mode === 'PLAYING' && hud.viradhaMukti && (
          <ViradhaMuktiHUD
            state={hud.viradhaMukti}
            showMissionHint={viradhaHintOpen}
            onAcceptMessenger={() => engineRef.current?.acceptViradhaMessengerQuest()}
            onTriggerMove={(move) => engineRef.current?.triggerViradhaBossMove(move)}
            onContinueAfterBrahma={() => engineRef.current?.continueViradhaAfterBrahma()}
            onTravelToVillage={() => engineRef.current?.travelToViradhaVillage()}
          />
        )}

        {/* Title / Pause / Story / Unlock / Defeat / Victory Overlay */}
        <OverlayModals
          mode={mode}
          hud={hud}
          showPerfStats={showPerfStats}
          lanSession={lanSession}
          onlineSession={onlineSession}
          onStartGame={handleStartGame}
          onResume={handleResume}
          onRevive={handleRevive}
          onRestart={handleRestart}
          onChangeQualityMode={handleChangeQualityMode}
          onRerunBenchmark={handleRerunBenchmark}
          onTogglePerfStats={handleTogglePerfStats}
          onOpenControlCustomizer={() => setCustomizingControls(true)}
          onOpenLanMultiplayer={() => setLanModalOpen(true)}
          onOpenOnlineMultiplayer={() => setOnlineModalOpen(true)}
          onQuickStartOnline={handleQuickStartOnline}
          onOpenHeroSwitcher={() => setHeroSwitcherOpen(true)}
          selectedBookId={selectedBookId}
          onOpenBooksModal={() => setBooksModalOpen(true)}
          onDismissStoryIntro={handleDismissStoryIntro}
          onDismissUnlockPopup={handleDismissUnlockPopup}
          onOpenRigStudio={handleOpenRigStudio}
        />

        {/* Books of Ramayana (7 Kandas) Selector Modal */}
        {booksModalOpen && (
          <BooksModal
            selectedBookId={selectedBookId}
            activeGuidedMissionId={hud.missionGuide?.missionId ?? null}
            astrasUnlockedCount={availableUnlockedCount}
            onSelectBook={handleSelectBook}
            onStartSelectedBook={(bookId) => {
              setBooksModalOpen(false);
              if (mode === 'TITLE') {
                handleStartGame();
              } else if (mode === 'PAUSED') {
                handleResume();
              }
              if (bookId === 'SUNDARA_KANDA') {
                engineRef.current?.startSundaraRescueMission();
              } else if (bookId === 'ARANYA_KANDA') {
                engineRef.current?.selectMissionForGuidance('viradha_mukti');
              } else if (bookId === 'BALA_KANDA') {
                engineRef.current?.selectMissionForGuidance('mission_sabha');
              }
            }}
            onSelectMission={(_bookId, missionId) => {
              setBooksModalOpen(false);
              if (mode === 'TITLE') {
                handleStartGame();
              } else if (mode === 'PAUSED') {
                handleResume();
              }
              engineRef.current?.selectMissionForGuidance(missionId);
            }}
            onClose={() => setBooksModalOpen(false)}
          />
        )}

        {/* Dynamic Playable Deity Hero Switcher Modal */}
        {heroSwitcherOpen && (
          <HeroSwitcherModal
            activeHeroId={hud.activeHeroId}
            customHero={customHero}
            onSelectHero={(heroId) => {
              setCustomHero((prev) => (prev ? { ...prev, active: false } : null));
              handleSelectHero(heroId);
            }}
            onUploadCustomHero={handleUploadCustomHero}
            onQuickTestViradha={handleQuickTestViradha}
            onToggleCustomSkeleton={handleToggleCustomSkeleton}
            onFlipCustomFacing={handleFlipCustomFacing}
            onClearCustomHero={handleClearCustomHero}
            onClose={() => setHeroSwitcherOpen(false)}
          />
        )}

        {/* Interactive Touch Control Layout & Size Editor */}
        {mode === 'PAUSED' && customizingControls && (
          <ControlCustomizerModal
            layout={controlLayout}
            viewport={viewport}
            onChangeLayout={setControlLayout}
            onClose={() => setCustomizingControls(false)}
          />
        )}

        {/* Offline Wi-Fi Hotspot LAN Multiplayer Modal (2–6 Players) */}
        {lanModalOpen && lanClientRef.current && (
          <LanMultiplayerModal
            lanClient={lanClientRef.current}
            session={lanSession}
            profile={lanProfile}
            onUpdateProfile={setLanProfile}
            onClose={() => setLanModalOpen(false)}
            onEnterMatch={() => {
              setLanModalOpen(false);
              handleStartGame();
            }}
          />
        )}

        {/* Firebase Online Multiplayer Modal (2–6 Players) */}
        {onlineModalOpen && onlineClientRef.current && (
          <OnlineMultiplayerModal
            onlineClient={onlineClientRef.current}
            session={onlineSession}
            profile={lanProfile}
            onUpdateProfile={setLanProfile}
            onClose={() => setOnlineModalOpen(false)}
            onEnterWorld={() => {
              setOnlineModalOpen(false);
              if (mode === 'PAUSED') {
                handleResume();
              } else {
                handleStartGame();
              }
            }}
          />
        )}

        {/* Automated 3D Model Rigging & Animation System (KineticRig Studio) */}
        {rigStudioOpen && (
          <React.Suspense
            fallback={
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E1117] text-xs font-medium text-[#CBD5E1]">
                Loading KineticRig Studio...
              </div>
            }
          >
            <RigStudioApp
              onClose={handleCloseRigStudio}
              onUseInGame={(source, name) => {
                void runAutoRigHero(source, name, { showSkeleton: false, flipFacing: false });
              }}
            />
          </React.Suspense>
        )}
      </div>
    </div>
  );
}
