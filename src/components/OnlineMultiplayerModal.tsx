import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Globe,
  LogOut,
  Play,
  RefreshCw,
  Users,
  X,
} from 'lucide-react';
import {
  ONLINE_MAX_PLAYERS,
  sanitizeOnlineRoomCode,
  type OnlineMultiplayerClient,
  type OnlineSessionSnapshot,
} from '../engine/onlineMultiplayer';
import {
  getHeroPreset,
  LAN_HERO_PRESETS,
  sanitizeLanName,
} from '../shared/lanMultiplayer';
import type { LanLocalProfile } from './LanMultiplayerModal';
import { testConnection } from '../firebase/config';

interface OnlineMultiplayerModalProps {
  onlineClient: OnlineMultiplayerClient;
  session: OnlineSessionSnapshot;
  profile: LanLocalProfile;
  onUpdateProfile: (next: LanLocalProfile) => void;
  onClose: () => void;
  onEnterWorld: () => void;
}

export const OnlineMultiplayerModal: React.FC<OnlineMultiplayerModalProps> = ({
  onlineClient,
  session,
  profile,
  onUpdateProfile,
  onClose,
  onEnterWorld,
}) => {
  const [tab, setTab] = useState<'JOIN' | 'CREATE'>('JOIN');
  const [authMode, setAuthMode] = useState<'SIGNUP' | 'LOGIN'>('SIGNUP');
  const [gmail, setGmail] = useState('');
  const [password, setPassword] = useState('');
  const [playerName, setPlayerName] = useState(profile.playerName);
  const [heroId, setHeroId] = useState(profile.heroId);
  const [roomName, setRoomName] = useState('Ayodhya Online');
  const [joinCode, setJoinCode] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    void testConnection();
  }, []);

  useEffect(() => {
    if (session.signedIn && !session.active) {
      void onlineClient.refreshOpenRooms();
    }
  }, [onlineClient, session.signedIn, session.active]);

  const commitProfile = (nextName: string, nextHeroId: string) => {
    const cleanName = sanitizeLanName(nextName, session.userDisplayName || 'Lord Ram').slice(0, 20);
    const cleanHero = getHeroPreset(nextHeroId).id;
    onUpdateProfile({ playerName: cleanName, heroId: cleanHero });
    return { cleanName, cleanHero };
  };

  const handleEmailAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { cleanName, cleanHero } = commitProfile(playerName, heroId);
    const ok =
      authMode === 'SIGNUP'
        ? await onlineClient.signUpWithEmail(gmail, password, cleanName)
        : await onlineClient.signInWithEmail(gmail, password);
    if (ok) {
      setPassword('');
      const joined = await onlineClient.quickStartOnline(cleanName, cleanHero);
      if (joined) {
        onEnterWorld();
      }
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { cleanName, cleanHero } = commitProfile(playerName, heroId);
    const ok = await onlineClient.createRoom(roomName, cleanName, cleanHero);
    if (ok) {
      setJoinCode('');
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { cleanName, cleanHero } = commitProfile(playerName, heroId);
    await onlineClient.joinRoom(joinCode, cleanName, cleanHero);
  };

  const handleCopyCode = async () => {
    if (!session.roomCode) return;
    try {
      await navigator.clipboard.writeText(session.roomCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard failures on restricted contexts
    }
  };

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#0D1016]/88 p-3 sm:p-4">
      <div className="w-full max-w-[560px] max-h-[92%] overflow-y-auto rounded-xl border border-amber-300/40 bg-[#0D1016] p-4 sm:p-5 space-y-3.5 text-[#F7F1E3]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-amber-200/15 pb-3">
          <div className="space-y-0.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-300">
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Online Multiplayer · 2–{ONLINE_MAX_PLAYERS} Players</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#F7F1E3]">
              Ayodhya Online World
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Online Multiplayer"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-amber-200/20 bg-[#141923] text-[#DFD7C8] hover:border-amber-300/60 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Error banner */}
        {session.error && (
          <div
            role="alert"
            className="rounded-md border border-rose-400/50 bg-[#2A0E15] px-3 py-2 text-xs text-rose-200 leading-snug"
          >
            {session.error}
          </div>
        )}

        {!session.signedIn ? (
          <div className="space-y-3">
            {/* Gmail & Password Create ID / Login (works on ALL phones & domains!) */}
            <form
              onSubmit={(e) => void handleEmailAuthSubmit(e)}
              className="rounded-lg border border-sky-400/35 bg-[#101824] p-4 space-y-3"
            >
              <div className="grid grid-cols-2 gap-1.5 rounded-md border border-amber-200/20 bg-[#0D1016] p-1">
                <button
                  type="button"
                  onClick={() => {
                    onlineClient.clearError();
                    setAuthMode('SIGNUP');
                  }}
                  className={`rounded py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                    authMode === 'SIGNUP'
                      ? 'bg-[#D99B26] text-[#101319]'
                      : 'text-[#DFD7C8] hover:text-amber-200'
                  }`}
                >
                  Create New ID
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onlineClient.clearError();
                    setAuthMode('LOGIN');
                  }}
                  className={`rounded py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                    authMode === 'LOGIN'
                      ? 'bg-[#D99B26] text-[#101319]'
                      : 'text-[#DFD7C8] hover:text-amber-200'
                  }`}
                >
                  Login with Gmail
                </button>
              </div>

              {authMode === 'SIGNUP' && (
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#C9C1B2]">
                    Player Name
                  </span>
                  <input
                    type="text"
                    maxLength={20}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="Your warrior name"
                    className="w-full rounded-md border border-amber-200/20 bg-[#0D1016] px-3 py-2 text-xs text-[#F7F1E3] focus:border-amber-300 focus:outline-none"
                  />
                </label>
              )}

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#C9C1B2]">
                  Gmail / Email Address
                </span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={gmail}
                  onChange={(e) => setGmail(e.target.value)}
                  placeholder="yourname@gmail.com"
                  className="w-full rounded-md border border-amber-200/20 bg-[#0D1016] px-3 py-2 text-xs text-[#F7F1E3] focus:border-amber-300 focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#C9C1B2]">
                  Password (6+ characters)
                </span>
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete={authMode === 'SIGNUP' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full rounded-md border border-amber-200/20 bg-[#0D1016] px-3 py-2 text-xs text-[#F7F1E3] focus:border-amber-300 focus:outline-none"
                />
              </label>

              <button
                type="submit"
                disabled={session.connecting || !session.authReady}
                className="w-full rounded-md bg-[#D99B26] px-4 py-2.5 text-sm font-semibold text-[#101319] hover:bg-[#E8AE3B] disabled:opacity-50 cursor-pointer"
              >
                {session.connecting
                  ? 'Connecting...'
                  : authMode === 'SIGNUP'
                  ? 'Create ID & Play Online'
                  : 'Login & Play Online'}
              </button>
            </form>

            {/* Quick 1-click Google Sign-In option */}
            <div className="rounded-lg border border-amber-200/15 bg-[#131720] p-3 text-center space-y-2">
              <p className="text-[11px] text-[#9B9384]">OR</p>
              <button
                type="button"
                disabled={session.connecting || !session.authReady}
                onClick={() => void onlineClient.signInWithGoogle()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-md border border-sky-400/50 bg-[#101B29] px-4 py-2 text-xs font-semibold text-sky-200 hover:border-sky-300 hover:bg-[#16273B] disabled:opacity-50 cursor-pointer"
              >
                <Globe className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                <span>Sign in with Google Popup</span>
              </button>
            </div>
          </div>
        ) : !session.active ? (
          <>
            {/* Signed-in strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-400/25 bg-[#101820] px-3 py-2 text-xs">
              <span className="text-emerald-300 font-medium truncate">
                Signed in as {session.userDisplayName || 'Player'}
              </span>
              <button
                type="button"
                onClick={() => void onlineClient.signOutUser()}
                className="inline-flex items-center gap-1 rounded border border-amber-200/20 bg-[#171E2B] px-2 py-1 text-[10.5px] text-[#DFD7C8] hover:border-rose-300/60 cursor-pointer"
              >
                <LogOut className="h-3 w-3" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>

            {/* Name & Hero picker */}
            <div className="rounded-lg border border-amber-200/15 bg-[#131720] p-3.5 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#C9C1B2]">
                    Warrior Name
                  </span>
                  <input
                    type="text"
                    maxLength={20}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    onBlur={() => commitProfile(playerName, heroId)}
                    placeholder="Lord Ram"
                    className="w-full rounded-md border border-amber-200/20 bg-[#0D1016] px-3 py-1.5 text-xs text-[#F7F1E3] focus:border-amber-300 focus:outline-none"
                  />
                </label>

                <div className="space-y-1">
                  <span className="text-[11px] font-medium text-[#C9C1B2]">
                    Hero Identity
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {LAN_HERO_PRESETS.map((preset) => {
                      const active = heroId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setHeroId(preset.id);
                            commitProfile(playerName, preset.id);
                          }}
                          className={`inline-flex items-center justify-center gap-1 rounded border px-1.5 py-1 text-[10px] font-medium cursor-pointer transition-colors ${
                            active
                              ? 'border-amber-300 bg-[#D99B26]/20 text-amber-200'
                              : 'border-amber-200/15 bg-[#0D1016] text-[#C9C1B2] hover:border-amber-200/40'
                          }`}
                        >
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: preset.accentHex }}
                          />
                          <span className="truncate">{preset.label.replace('Lord ', '')}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Join vs Create */}
            <div className="grid grid-cols-2 gap-2 rounded-lg border border-amber-200/20 bg-[#131720] p-1">
              <button
                type="button"
                onClick={() => {
                  onlineClient.clearError();
                  setTab('JOIN');
                }}
                className={`rounded-md py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  tab === 'JOIN'
                    ? 'bg-[#D99B26] text-[#101319]'
                    : 'text-[#DFD7C8] hover:text-amber-200'
                }`}
              >
                Join Online Room
              </button>
              <button
                type="button"
                onClick={() => {
                  onlineClient.clearError();
                  setTab('CREATE');
                }}
                className={`rounded-md py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  tab === 'CREATE'
                    ? 'bg-[#D99B26] text-[#101319]'
                    : 'text-[#DFD7C8] hover:text-amber-200'
                }`}
              >
                Create Online Room
              </button>
            </div>

            {tab === 'JOIN' ? (
              <div className="space-y-3">
                <form
                  onSubmit={(e) => void handleJoinSubmit(e)}
                  className="rounded-lg border border-amber-200/15 bg-[#131720] p-3.5 flex gap-2 items-end"
                >
                  <label className="flex-1 space-y-1">
                    <span className="text-[11px] font-medium text-amber-300">
                      Room Code
                    </span>
                    <input
                      type="text"
                      maxLength={8}
                      value={joinCode}
                      onChange={(e) => setJoinCode(sanitizeOnlineRoomCode(e.target.value))}
                      placeholder="e.g. A7K2M9"
                      className="w-full rounded-md border border-amber-300/50 bg-[#0D1016] px-3 py-2 font-mono-tabular text-xs font-semibold tracking-widest text-amber-200 focus:border-amber-300 focus:outline-none"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={session.connecting}
                    className="rounded-md bg-[#D99B26] px-4 py-2 text-xs font-semibold text-[#101319] hover:bg-[#E8AE3B] disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    {session.connecting ? 'Joining...' : 'Join'}
                  </button>
                </form>

                {/* Open rooms list */}
                <div className="rounded-lg border border-amber-200/15 bg-[#131720] p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-sky-200">
                      Open Rooms
                    </span>
                    <button
                      type="button"
                      disabled={session.loadingRooms}
                      onClick={() => void onlineClient.refreshOpenRooms()}
                      className="inline-flex items-center gap-1 rounded border border-amber-200/20 bg-[#191F2C] px-2 py-1 text-[10px] text-[#DFD7C8] hover:border-amber-300/60 cursor-pointer"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${session.loadingRooms ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>Refresh</span>
                    </button>
                  </div>

                  {session.openRooms.length === 0 ? (
                    <p className="rounded border border-dashed border-amber-200/15 bg-[#0D1016]/70 px-3 py-2.5 text-[11px] text-[#9B9384]">
                      No open rooms found yet. Create one above and share its 6-character code with friends.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-[150px] overflow-y-auto">
                      {session.openRooms.map((room) => (
                        <div
                          key={room.roomId}
                          className="flex items-center justify-between gap-2 rounded-md border border-amber-200/20 bg-[#0F131B] px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#F7F1E3]">
                              {room.roomName}
                            </p>
                            <p className="font-mono-tabular text-[10px] text-amber-200">
                              Code: {room.roomCode}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={session.connecting}
                            onClick={() => {
                              const { cleanName, cleanHero } = commitProfile(playerName, heroId);
                              void onlineClient.joinRoom(room.roomCode, cleanName, cleanHero);
                            }}
                            className="rounded border border-sky-400/50 bg-sky-500/20 px-3 py-1 text-[10.5px] font-semibold text-sky-200 hover:bg-sky-500/30 cursor-pointer shrink-0"
                          >
                            Join
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleCreateSubmit(e)}
                className="rounded-lg border border-amber-200/15 bg-[#131720] p-3.5 space-y-3"
              >
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#C9C1B2]">
                    Room Name
                  </span>
                  <input
                    type="text"
                    maxLength={28}
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    placeholder="Ayodhya Online"
                    className="w-full rounded-md border border-amber-200/20 bg-[#0D1016] px-3 py-1.5 text-xs text-[#F7F1E3] focus:border-amber-300 focus:outline-none"
                  />
                </label>

                <button
                  type="submit"
                  disabled={session.connecting}
                  className="w-full rounded-md bg-[#D99B26] px-4 py-2.5 text-xs font-semibold text-[#101319] hover:bg-[#E8AE3B] disabled:opacity-50 cursor-pointer"
                >
                  {session.connecting
                    ? 'Creating Online Room...'
                    : `Create Online Room (Up to ${ONLINE_MAX_PLAYERS} Players)`}
                </button>
              </form>
            )}
          </>
        ) : (
          /* Active online room view */
          <div className="space-y-3.5">
            <div className="rounded-lg border border-sky-400/35 bg-[#111926] p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-sky-300 font-semibold">
                    Live Online Room
                  </p>
                  <h3 className="font-display text-lg font-semibold text-[#F7F1E3]">
                    {session.roomName}
                  </h3>
                </div>
                <div className="flex items-center gap-2 font-mono-tabular text-xs">
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="inline-flex items-center gap-1.5 rounded border border-amber-300/50 bg-[#0D1016] px-2.5 py-1 text-amber-200 font-semibold hover:border-amber-300 cursor-pointer"
                  >
                    <span>{session.roomCode}</span>
                    {copiedCode ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                    )}
                  </button>
                  <span className="inline-flex items-center gap-1 rounded border border-emerald-400/35 bg-[#0D1016] px-2.5 py-1 text-emerald-300">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {session.players.length}/{ONLINE_MAX_PLAYERS}
                    </span>
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-[#B8C4D0]">
                Share code <span className="font-mono-tabular font-bold text-amber-200">{session.roomCode}</span>{' '}
                with friends so they can join from any device and explore together.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {session.players.map((player) => {
                const hero = getHeroPreset(player.heroId);
                return (
                  <div
                    key={player.id}
                    className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 ${
                      player.isSelf
                        ? 'border-amber-300/60 bg-[#1B2130]'
                        : 'border-amber-200/20 bg-[#131720]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-3 w-3 rounded-full shrink-0 border border-white/30"
                        style={{ backgroundColor: player.accentHex || hero.accentHex }}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#F7F1E3] flex items-center gap-1">
                          <span className="truncate">{player.name}</span>
                          {player.isSelf && (
                            <span className="text-[10px] text-amber-300">(You)</span>
                          )}
                          {player.isHost && (
                            <Crown
                              className="h-3 w-3 text-amber-400 shrink-0"
                              aria-label="Room Host"
                            />
                          )}
                        </p>
                        <p className="text-[10px] text-[#A8A092]">{hero.label}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={onEnterWorld}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-md bg-[#D99B26] px-4 py-2.5 text-xs font-semibold text-[#101319] hover:bg-[#E8AE3B] cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>Play Online Now</span>
              </button>

              <button
                type="button"
                onClick={() => void onlineClient.leaveRoom()}
                className="rounded-md border border-rose-400/40 bg-[#221218] px-4 py-2.5 text-xs font-medium text-rose-200 hover:border-rose-400/75 cursor-pointer"
              >
                {session.isHost ? 'Close Room' : 'Leave Room'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
