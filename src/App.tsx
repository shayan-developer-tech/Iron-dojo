import { useCallback, useEffect, useRef, useState } from 'react';
import { ArcadeHud } from './components/ArcadeHud';
import { FightingGameEngine } from './game/gameEngine';
import {
  ArenaId,
  CharacterId,
  Difficulty,
  FighterId,
  HudSnapshot,
  ROUND_DURATION_SECONDS,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  roundNumber: 1,
  timerSeconds: ROUND_DURATION_SECONDS,
  bannerText: null,
  bannerSubtext: null,
  p1Character: 'ronaldo',
  cpuCharacter: 'sonic',
  arenaId: 'stadium',
  p1CustomGlbName: null,
  cpuCustomGlbName: null,
  p1Health: 100,
  p1TrailHealth: 100,
  p1MaxHealth: 100,
  p1Meter: 25,
  p1GuardMeter: 100,
  p1Skill1Cd: 0,
  p1Skill2Cd: 0,
  p1RoundsWon: 0,
  p1Combo: 0,
  cpuHealth: 92,
  cpuTrailHealth: 92,
  cpuMaxHealth: 92,
  cpuMeter: 25,
  cpuGuardMeter: 100,
  cpuSkill1Cd: 0,
  cpuSkill2Cd: 0,
  cpuRoundsWon: 0,
  cpuCombo: 0,
  winner: null,
  gamepadConnected: false,
  gamepadName: null,
  calloutP1: null,
  calloutCpu: null,
  difficulty: 'challenger',
  muted: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FightingGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [webglError, setWebglError] = useState<string | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    try {
      const engine = new FightingGameEngine(container, (snapshot) => {
        setHud(snapshot);
      });
      engineRef.current = engine;
    } catch (err) {
      setWebglError(
        err instanceof Error ? err.message : 'Unable to initialize 3D WebGL arena.',
      );
    }

    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  // Keyboard shortcuts for Mute (M)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyM' && !e.repeat) {
        engineRef.current?.toggleMute();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleGoToCharSelect = useCallback(() => {
    engineRef.current?.goToCharSelect();
  }, []);

  const handleGoToArenaSelect = useCallback(() => {
    engineRef.current?.goToArenaSelect();
  }, []);

  const handleSelectCharacters = useCallback((p1: CharacterId, cpu: CharacterId) => {
    engineRef.current?.setCharacters(p1, cpu);
  }, []);

  const handleSelectArena = useCallback((arenaId: ArenaId) => {
    engineRef.current?.setArena(arenaId);
  }, []);

  const handleImportGlb = useCallback((side: FighterId, file: File) => {
    void engineRef.current?.importGlb(side, file);
  }, []);

  const handleStartMatch = useCallback((difficulty?: Difficulty) => {
    engineRef.current?.startMatch(difficulty);
  }, []);

  const handleSelectDifficulty = useCallback((difficulty: Difficulty) => {
    engineRef.current?.setDifficulty(difficulty);
  }, []);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleReturnToTitle = useCallback(() => {
    engineRef.current?.returnToTitle();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-zinc-950">
      {/* Isolated Three.js Canvas Mount */}
      <div
        ref={mountRef}
        className="absolute inset-0 w-full h-full"
        aria-label="Iron Arena 2.5D Three.js Fighting Game"
      />

      {webglError ? (
        <div className="absolute inset-0 z-20 flex items-center justify-center p-6 bg-zinc-950/95">
          <div className="max-w-md text-center bg-zinc-900 border border-white/15 rounded-xl p-6">
            <h1 className="font-display font-bold text-2xl text-white uppercase">
              3D Arena Unavailable
            </h1>
            <p className="mt-2 text-sm text-zinc-300 font-sans">{webglError}</p>
          </div>
        </div>
      ) : (
        <ArcadeHud
          hud={hud}
          onGoToCharSelect={handleGoToCharSelect}
          onGoToArenaSelect={handleGoToArenaSelect}
          onSelectCharacters={handleSelectCharacters}
          onSelectArena={handleSelectArena}
          onImportGlb={handleImportGlb}
          onStartMatch={handleStartMatch}
          onSelectDifficulty={handleSelectDifficulty}
          onTogglePause={handleTogglePause}
          onReturnToTitle={handleReturnToTitle}
          onToggleMute={handleToggleMute}
        />
      )}
    </main>
  );
}
