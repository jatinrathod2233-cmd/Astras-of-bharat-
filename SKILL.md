---
name: astras-of-bharata-ramayana-3d
description: Architecture, module map, gameplay systems, shader rules, i18n, pathfinding guidance, and modification guide for the Astras of Bharata 3D Ramayana open-world web application (React 19 + Vite + Three.js 0.187 + Express + Tailwind v4). Use whenever extending missions, books, heroes, weapons, Astras, wildlife, Hindi voices, UI translations, lighting, or 3D shaders in this repository.
---

# Astras of Bharata — Project Skill Guide

A 3D Ramayana-inspired open-world action-adventure game built with **React 19**, **TypeScript**, **Vite 8**, **Three.js `^0.187.0`**, **Tailwind CSS v4**, and an **Express** backend (`server.ts`) providing server-side Gemini Hindi TTS voice synthesis, LAN multiplayer room coordination, and projectile authority.

---

## 1. Quick Commands

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start Express + Vite dev server on port 3000 (`tsx server.ts`) |
| `npm run build` | Production Vite build (`vite build`) |
| `npm run start` | Production server (`node server.ts`) |
| `npm run lint` | TypeScript typecheck (`tsc --noEmit`) |
| `npm run android:sync` | Build & sync web assets for Android wrapper |

---

## 2. Project Map

### Core Engine (`src/engine/`)
- **`RamayanaWorldEngine.ts`** — Central Three.js simulation engine: world streaming, day/night lighting, heroes, combat, mounts (Ratha, Horse, Elephant), cameras (1P & 2P), HUD snapshots (`emitHud`), input handling, and system orchestration.
- **`worldData.ts`** — Terrain height (`groundHeightAt`), river centerline (`riverCenterX`), `MISSIONS` (Bala Kanda main missions), district boundaries, and world anchors (`THRONE_POS`, `TRAINING_GROUND_POS = { x: -35, z: -75 }`, `DEMON_VILLAGE_CENTER_X = 2500`, `DEMON_VILLAGE_CENTER_Z = 0`).
- **`hanumanRescueMission.ts`** — Sundara Kanda 3-mission progression: 50 captive villagers in Demon Village (`DEMON_VILLAGE_ENTRY = { x: 2425, z: 0 }`) → Ayodhya green sanctuary ring (`AYODHYA_SAFE_ZONE = { x: 0, z: 12, radius: 9.5 }`), Anima barrier gates, Mahima obsidian boulders, orbiting carried-captive halo, and `getActiveGuidanceTarget(px, pz)`.
- **`missionPathfinding.ts`** — 3D pathfinding guidance system: 18 animated flowing ground chevron arrows (`MeshBasicMaterial`, zero custom shaders), pulsing concentric objective circle, and translucent sky beacon pillar.
- **`hanumanSanctuary.ts`** — 2 km sky island sanctuary, castle interior, return/ascension pads, and flat-fronted square-chested Lord Hanuman statue.
- **`trainingWeapons.ts`** — 6 universal pickupable & selectable PBR weapons in Astra-Shala (`GADA`, `BHALA`, `KHADGA`, `PARASHU`, `TRISHUL`, `TALWAR`). Any hero can wield any weapon while their main weapon rests on their back (`rigWeaponStates` WeakMap).
- **`astraConfig.ts`**, **`AstraQuestSystem.ts`**, **`AstraPickupSystem.ts`**, **`astraVfx.ts`** — 5 Divine Astras (`AGNEYASTRA`, `VARUNASTRA`, `VAYAVYASTRA`, `NAGASTRA`, `BRAHMASTRA`), cooldowns, trials, VFX sprite bursts, and Hindi mantra voiceover config.
- **`heroProfiles.ts`** — Playable deities (`RAM`, `HANUMAN`, `LAKSHMAN`, `BHARAT`) with scales, abilities, and stats (Hanuman: `maxHp: 1000`, `maxPrana: 200`, flight capable).
- **`mountainFlora.ts`** — Full-mountain stratified grass blanket + edible mountain cherries (2.0s eat time, full 100 energy + 15s stamina boost).
- **`wildlifeSystem.ts`** — Birds (chirp, dove, peacock, eagle), rabbits, and detailed peacocks near all mahals and Sarayu Nadi ghats.
- **`cameraSystem.ts`** — First-person and second-person waist-framed camera logic (automatically scales with `HERO_PROFILES[id].scale * currentHanumanSizeScale`).
- **`QualityManager.ts`**, **`HardwareProfiler.ts`**, **`MobileLodManager.ts`**, **`OcclusionCullingManager.ts`**, **`ObjectPoolManager.ts`**, **`StaticColliderSpatialGrid.ts`**, **`DynamicAssetScaler.ts`** — Performance, LOD, culling, pooling, and hardware profiling.
- **`LanMultiplayerClient.ts`**, **`ProjectileSyncClient.ts`** — Client networking for offline hotspot co-op (2–6 players).
- **`models.ts`**, **`textures.ts`** — Procedural 3D architecture, character rigs, and PBR canvas textures.

### Shared (`src/shared/`)
- **`ramayanaBooks.ts`** — All 7 classic Kandas + `OTHER_BOOK` (`+`), mission lists, and `localStorage` book persistence (`astras_selected_book_v1`).
- **`npcVoices.ts`** — NPC personas (`CITIZEN`, `WOMAN`, `CHILD`, etc.) and Hindi dialogue lines.
- **`projectilePhysics.ts`** — Shared ballistic & capsule-intersection helpers.
- **`lanMultiplayer.ts`** — Shared LAN room/seat types.

### Internationalization (`src/i18n/`)
- **`translations.ts`** — Full UI, Books, Missions, Siddhi, and **destination arrival instructions** across 5 languages:
  - `en` (English), `hi` (हिन्दी), `gu` (ગુજરાતી), `sa` (संस्कृतम्), `zh` (中文).
- **`LanguageContext.tsx`** — `LanguageProvider` + `useLanguage()` hook persisted in `localStorage`.

### UI Components (`src/components/`)
- **`GameHUD.tsx`** — Minimap, hero vitals, reticle, screen-projected enemy aim-lock bracket, audio/pause controls, and touch pads.
- **`MissionGuidanceHUD.tsx`** — Top-center rotating directional compass arrow + live distance + **Destination Reached** step-by-step action card with one-tap shortcut buttons (`Lift Captives`, `Anima`, `Mahima`, `Interact`).
- **`HanumanSiddhiHUD.tsx`** — Sundara Kanda progress tracker, quick-travel (`To Demon Village` / `To Ayodhya`), contextual `Lift Captives (E)` prompt, and `Anima (Z)` / `Normal (N)` / `Mahima (M)` size manipulation bar.
- **`BooksModal.tsx`** — Two-column Kanda selector with clickable mission cards that immediately activate 3D pathfinding guidance.
- **`LanguageSelector.tsx`** — Available as `compact-dropdown` (Title screen & in-game right edge) and `inline` (Pause Settings).
- **`TrainingWeaponsUI.tsx`** — Compact `Weapons` button, pickup prompt, and universal weapon drawer.
- **`AstraInventoryUI.tsx`**, **`DivyastraRadialWheel.tsx`**, **`AstraIcons.tsx`** — Astra bag, proximity pickup toast, and hold-`Q` radial selector.
- **`OverlayModals.tsx`** — Title, Pause (Settings + Journal + Language + Graphics), Story Intro, Unlock Popup, Regroup (Defeated), and Victory overlays.
- **`TouchActionPad.tsx`**, **`TouchJoystick.tsx`**, **`ControlCustomizerModal.tsx`** — Mobile/touch controls with direct Move/Lock repositioning for the Fire & Astra buttons.
- **`HeroSwitcherModal.tsx`**, **`LanMultiplayerModal.tsx`**, **`MinimapRadar.tsx`** — Hero selection, co-op room UI, and radar minimap.

### Server (`src/server/`)
- **`npcVoiceService.ts`** — Gemini Hindi TTS synthesis route (`GET /api/audio/npc/:lineId`) with browser fallback.
- **`brahmastraVoiceService.ts`** — Hindi Brahmastra summon/release voice routes.
- **`lanRoomServer.ts`** — LAN hotspot multiplayer room state.
- **`projectileAuthority.ts`** — Server-side projectile validation.

---

## 3. Controls & Keybindings

| Key | Action |
| :--- | :--- |
| `WASD` / Joystick | Move |
| `E` | Interact (Ascend Throne, Mount/Dismount, Pick up Training Weapon, **Lift Captives**, Talk to NPC) |
| `F` | Bow / Fire |
| `Q` (hold) / `1–5` | Divyastra Radial Wheel / Quick Astra select |
| `X` | Shoot equipped Astra |
| `R` | Chakra |
| `H` | Switch Hero (`RAM`, `HANUMAN`, `LAKSHMAN`, `BHARAT`) |
| `U` | Toggle Flight (Hanuman) |
| `B` | Hero Special Ability |
| `K` | Toggle 1P / 2P Camera Perspective |
| `Z` / `N` / `M` | Hanuman Siddhi Size: **Anima** (`0.36×`) / **Normal** (`1.0×`) / **Mahima** (`1.75×` or `2.4×`) |
| `C` | Toggle Stealth |
| `V` | Auto-Drive |
| `G` | Switch Vehicle Seat |

---

## 4. `localStorage` Keys

| Key | Contents |
| :--- | :--- |
| `astras_hanuman_siddhi_v1` | Sundara Kanda stage, rescued count (`0–50`), gates (`0–3`), boulders (`0–3`), unlocked Anima/Mahima/Master flags |
| `astras_selected_book_v1` | Last selected Ramayana Kanda ID |
| `astras_ui_language_v1` | Active UI language (`en`, `hi`, `gu`, `sa`, `zh`) |
| `astras_show_fps_v1` | FPS/tier badge toggle (`1`/`0`) |
| `astras_lan_profile_v1` | Saved player name & hero ID for LAN rooms |

---

## 5. Critical Engineering Rules & Gotchas

1. **Three.js `0.187.0` Fragment Shaders — NEVER use `vNormal`**:
   - Inside `material.onBeforeCompile` fragment shaders, `vNormal` causes `ERROR: 'vNormal' : undeclared identifier`. Always use unconditional `normal` instead and bump `customProgramCacheKey()` when editing shaders.
2. **`spawnSpriteBurst` takes exactly 10 arguments**:
   - `(x, y, z, count, kind, speedMin, speedMax, life, scale, particleScale)`
   - Valid `kind` values include `'GOLD'`, `'EMBER'`, etc. (do not pass `'FIRE'`).
3. **Fog & Texture Clarity**:
   - Keep `this.scene.fog = null` and preserve `anisotropyCap: 16` across quality profiles.
4. **Bright, Low-Darkness Lighting Baseline**:
   - Initial `renderer.toneMappingExposure = 1.26`; dynamic range `lerp(1.26, 1.72, nightFactor) + twilight * 0.12`.
   - `hemiLight.intensity`: `lerp(1.38, 1.22, nightFactor)`; `keyLight` moonlight stays bright (`2.05 * Math.max(moonStrength, nightFactor * 0.88)`).
   - Keep night sky colors luminous indigo (`_colSkyZNight: 0x223b6e`, `_colSkyMNight: 0x32528f`, `_colSkyHNight: 0x4d73b8`) and volcanic outpost slate warm (`_colAsh: 0x6b565c`).
   - Trial/storm darkening override (`darkBlend`) must stay gentle (max `0.32` key reduction, `0.25` hemi reduction).
5. **Tone & Copy Guidelines**:
   - Keep all UI copy, mission descriptions, Astra stories, and translations **light, clear, grounded, and constructive**—avoid gloomy, bleak, or overly cynical wording.
6. **Camera Heading Math**:
   - Forward = `(-Math.sin(camYaw), -Math.cos(camYaw))`, Right = `(Math.cos(camYaw), -Math.sin(camYaw))`.
   - Relative compass bearing: `Math.atan2(dx * rightX + dz * rightZ, dx * fwdX + dz * fwdZ) * (180 / Math.PI)` (`0°` = ahead).
7. **2P Camera Scaling with Hanuman Siddhi**:
   - `applySecondPersonCamera` must keep multiplying `HERO_PROFILES[this.activeHeroId].scale * this.currentHanumanSizeScale` so the camera smoothly zooms in for Anima (`0.36×`) and pulls back for Mahima (`2.4×`).

---

## 6. Common Extension Recipes

### Adding a New Mission to Any Book
1. Add the mission stub to `src/shared/ramayanaBooks.ts` (set book `playable: true` if needed).
2. Add its translated `{ title, summary, steps[] }` in all 5 language packs inside `src/i18n/translations.ts`.
3. Add a waypoint/objective handler inside `resolveActiveGuidanceTarget()`, `selectMissionForGuidance()`, and `quickAction` logic in `src/engine/RamayanaWorldEngine.ts`.

### Adding a New UI Language
1. Extend `AppLanguage` and `LANGUAGE_OPTIONS` in `src/i18n/translations.ts`.
2. Add a complete `TranslationPack` object and register it in `TRANSLATIONS`.

### Adding a New Training Zone Weapon
1. Add spec + 3D mesh builder in `src/engine/trainingWeapons.ts`.
2. Add the ID to `TrainingWeaponId` in `src/types/world.ts`.
3. Pedestal placement, pickup (`E`), back-stow behavior, and damage multiplier apply automatically for all heroes.

### Verification Checklist
Run `compile_applet` (`vite build`) and `lint_applet` (`tsc --noEmit`) together after changes.
