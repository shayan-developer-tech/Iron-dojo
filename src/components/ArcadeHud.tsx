import React, { useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  Swords,
  Upload,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ARENA_PROFILES,
  ArenaId,
  CHARACTER_PROFILES,
  CharacterId,
  Difficulty,
  FighterId,
  HudCallout,
  HudSnapshot,
} from '../game/types';

interface ArcadeHudProps {
  hud: HudSnapshot;
  onGoToCharSelect: () => void;
  onGoToArenaSelect: () => void;
  onSelectCharacters: (p1: CharacterId, cpu: CharacterId) => void;
  onSelectArena: (arenaId: ArenaId) => void;
  onImportGlb: (side: FighterId, file: File) => void;
  onStartMatch: (difficulty?: Difficulty) => void;
  onSelectDifficulty: (difficulty: Difficulty) => void;
  onTogglePause: () => void;
  onReturnToTitle: () => void;
  onToggleMute: () => void;
}

const CHARACTER_LIST: CharacterId[] = [
  'ronaldo',
  'sonic',
  'sculpt',
  'gladiator',
  'muay_thai',
  'spiderman',
];

function CalloutBadge({ callout }: { callout: HudCallout }) {
  const colorClass =
    callout.tone === 'parry'
      ? 'text-yellow-200 border-yellow-300/80 bg-zinc-950/92'
      : callout.tone === 'counter'
        ? 'text-amber-200 border-amber-400/80 bg-zinc-950/92'
        : callout.tone === 'super'
          ? 'text-orange-200 border-orange-400/80 bg-zinc-950/92'
          : callout.tone === 'guard'
            ? 'text-sky-300 border-sky-400/50 bg-zinc-950/88'
            : callout.tone === 'launch'
              ? 'text-amber-300 border-amber-400/60 bg-zinc-950/88'
              : callout.tone === 'combo'
                ? 'text-orange-300 border-orange-400/60 bg-zinc-950/88'
                : 'text-zinc-100 border-white/25 bg-zinc-950/88';

  return (
    <div
      key={callout.id}
      className={`animate-combo-pop inline-block px-3 py-1 border text-sm font-display font-bold tracking-wider uppercase skew-x-[-8deg] ${colorClass}`}
    >
      <span className="inline-block skew-x-[8deg]">{callout.text}</span>
    </div>
  );
}

function SkillCooldownPill({
  keyLabel,
  skillName,
  cooldown,
}: {
  keyLabel: string;
  skillName: string;
  cooldown: number;
}) {
  const ready = cooldown <= 0.05;
  return (
    <div
      className={`flex items-center gap-1.5 px-2 py-0.5 border text-[10px] font-sans rounded ${
        ready
          ? 'bg-zinc-950/90 border-amber-400/45 text-zinc-100'
          : 'bg-zinc-950/80 border-white/10 text-zinc-400'
      }`}
    >
      <span className="font-mono font-bold text-amber-300">{keyLabel}</span>
      <span className="truncate max-w-[92px]">{skillName}</span>
      <span
        className={`font-mono font-bold tabular-nums ${
          ready ? 'text-emerald-400' : 'text-zinc-400'
        }`}
      >
        {ready ? 'RDY' : `${cooldown.toFixed(1)}s`}
      </span>
    </div>
  );
}

function ControlsGrid({ p1Char }: { p1Char: CharacterId }) {
  const profile = CHARACTER_PROFILES[p1Char];
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-left text-xs">
      <div className="bg-zinc-900/92 border border-white/10 rounded-lg p-3.5">
        <div className="font-display font-bold text-sm text-zinc-100 mb-2">
          Keyboard Controls · {profile.name}
        </div>
        <div className="space-y-1.5 text-zinc-300 font-sans">
          <div className="flex justify-between gap-4">
            <span className="text-zinc-400">Move / Jump / Crouch</span>
            <span className="font-mono text-zinc-100">A D / W / S</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-zinc-400">Dash / Backstep Evade</span>
            <span className="font-mono text-zinc-100">2× A/D or Shift</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-zinc-400">Light / Heavy Combo</span>
            <span className="font-mono text-zinc-100">J-J-J / K</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-zinc-400">Launcher → Jump Juggle</span>
            <span className="font-mono text-amber-300">S+J → W → Hit</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-zinc-400">Skill 1 ({profile.skills[1].name})</span>
            <span className="font-mono text-sky-300">U</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-zinc-400">Skill 2 ({profile.skills[2].name})</span>
            <span className="font-mono text-sky-300">I</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-zinc-400">Ultimate ({profile.skills[3].name})</span>
            <span className="font-mono text-yellow-300">L / O (100%)</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-zinc-400">Block / Just-Parry</span>
            <span className="font-mono text-emerald-300">Hold / Tap Back</span>
          </div>
        </div>
      </div>

      <div className="bg-zinc-900/92 border border-white/10 rounded-lg p-3.5">
        <div className="font-display font-bold text-sm text-zinc-100 mb-2">
          USB Gamepad (Auto-Detected)
        </div>
        <div className="space-y-1.5 text-zinc-300 font-sans">
          <div className="flex justify-between gap-4">
            <span className="text-zinc-400">Move / Jump / Crouch</span>
            <span className="font-mono text-zinc-100">L-Stick / D-Pad</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-zinc-400">Dash / Evade</span>
            <span className="font-mono text-zinc-100">LB / 2× Dir</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-zinc-400">Light / Heavy Attack</span>
            <span className="font-mono text-zinc-100">X / Y (Sq / Tri)</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-zinc-400">Skill 1 / Skill 2</span>
            <span className="font-mono text-sky-300">A / B (Cross / Cir)</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-zinc-400">Ultimate Art (100% Meter)</span>
            <span className="font-mono text-yellow-300">RB / RT</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-zinc-400">Analog Deadzone</span>
            <span className="font-mono text-zinc-200 tabular-nums">0.25</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-zinc-400">Pause / Start</span>
            <span className="font-mono text-zinc-100">Start</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export const ArcadeHud: React.FC<ArcadeHudProps> = ({
  hud,
  onGoToCharSelect,
  onGoToArenaSelect,
  onSelectCharacters,
  onSelectArena,
  onImportGlb,
  onStartMatch,
  onSelectDifficulty,
  onTogglePause,
  onReturnToTitle,
  onToggleMute,
}) => {
  const p1FileRef = useRef<HTMLInputElement | null>(null);
  const cpuFileRef = useRef<HTMLInputElement | null>(null);

  const p1Profile = CHARACTER_PROFILES[hud.p1Character];
  const cpuProfile = CHARACTER_PROFILES[hud.cpuCharacter];

  const p1Pct = Math.max(0, Math.min(100, (hud.p1Health / hud.p1MaxHealth) * 100));
  const p1TrailPct = Math.max(0, Math.min(100, (hud.p1TrailHealth / hud.p1MaxHealth) * 100));
  const cpuPct = Math.max(0, Math.min(100, (hud.cpuHealth / hud.cpuMaxHealth) * 100));
  const cpuTrailPct = Math.max(0, Math.min(100, (hud.cpuTrailHealth / hud.cpuMaxHealth) * 100));

  const p1MeterPct = Math.max(0, Math.min(100, hud.p1Meter));
  const cpuMeterPct = Math.max(0, Math.min(100, hud.cpuMeter));
  const p1GuardPct = Math.max(0, Math.min(100, hud.p1GuardMeter));
  const cpuGuardPct = Math.max(0, Math.min(100, hud.cpuGuardMeter));

  // Hidden file inputs for optional custom .GLB upload
  const fileInputs = (
    <>
      <input
        ref={p1FileRef}
        type="file"
        accept=".glb,.gltf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportGlb('p1', f);
          e.target.value = '';
        }}
      />
      <input
        ref={cpuFileRef}
        type="file"
        accept=".glb,.gltf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportGlb('cpu', f);
          e.target.value = '';
        }}
      />
    </>
  );

  if (hud.phase === 'title') {
    return (
      <div className="absolute inset-0 z-10 flex flex-col justify-between p-6 md:p-10 pointer-events-none">
        {fileInputs}
        <div className="flex items-center justify-between pointer-events-auto">
          <div className="flex items-center gap-2 text-xs font-sans text-zinc-300 bg-zinc-950/88 border border-white/15 px-3 py-1.5 rounded-md">
            <Gamepad2 className="w-4 h-4 text-zinc-300" />
            <span>
              {hud.gamepadConnected
                ? `USB Gamepad Connected${hud.gamepadName ? ` · ${hud.gamepadName.slice(0, 28)}` : ''}`
                : 'Keyboard + USB Gamepad Ready'}
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            className="flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium bg-zinc-950/88 border border-white/15 text-zinc-200 hover:bg-zinc-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>{hud.muted ? 'Audio Off' : 'Audio On'}</span>
          </button>
        </div>

        <div className="my-auto mx-auto max-w-2xl w-full text-center pointer-events-auto bg-zinc-950/86 border border-white/15 rounded-xl px-6 py-8 md:px-10 md:py-9 shadow-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded border border-amber-400/35 bg-amber-500/10 text-amber-300 text-[11px] font-display font-bold uppercase tracking-widest mb-3">
            2.5D Three.js Crossover Fighter
          </div>

          <h1 className="font-display font-bold text-5xl md:text-6xl tracking-tight text-white uppercase">
            Iron Arena
          </h1>
          <p className="mt-2 text-sm md:text-base text-zinc-300 font-sans">
            6 Crossover 3D Fighters across 5 Battle Arenas
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onGoToCharSelect}
              className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-zinc-950 font-display font-bold text-base tracking-wider uppercase transition-all cursor-pointer shadow-lg whitespace-nowrap shrink-0"
            >
              <Users className="w-5 h-5" />
              <span>Select Fighters & Stage</span>
            </button>

            <button
              type="button"
              onClick={() => onStartMatch()}
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg bg-red-600 hover:bg-red-500 active:scale-[0.98] text-white font-display font-bold text-base tracking-wider uppercase transition-all cursor-pointer shadow-lg whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Quick Fight</span>
            </button>
          </div>

          <div className="mt-5 text-xs text-zinc-400 font-sans">
            Press <span className="font-mono text-zinc-200">Enter</span> or{' '}
            <span className="font-mono text-zinc-200">Space</span> to Choose Fighters
          </div>
        </div>

        <div className="text-center pointer-events-none">
          <div className="inline-block bg-zinc-950/90 border border-white/12 px-4 py-2 rounded-md text-xs text-zinc-300 font-sans">
            A/D Move · Shift Dash · W Jump · S Crouch · J Light · K Heavy · U Skill 1 · I Skill 2 · L Ultimate · Back Block/Parry
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'charSelect') {
    return (
      <div className="absolute inset-0 z-10 flex flex-col justify-between p-4 md:p-7 pointer-events-none">
        {fileInputs}
        <div className="flex items-center justify-between pointer-events-auto">
          <button
            type="button"
            onClick={onReturnToTitle}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-zinc-950/90 border border-white/15 text-zinc-200 hover:bg-zinc-900 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Title</span>
          </button>

          <div className="bg-zinc-950/90 border border-white/15 px-4 py-1.5 rounded-md font-display font-bold text-sm tracking-wider uppercase text-amber-300">
            Step 1 · Choose Fighters
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-zinc-950/90 border border-white/15 text-zinc-200 hover:bg-zinc-900 transition-colors cursor-pointer"
          >
            {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>

        <div className="my-auto mx-auto w-full max-w-5xl pointer-events-auto bg-zinc-950/88 border border-white/15 rounded-xl p-5 md:p-6 shadow-2xl">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Player 1 Selection */}
            <div className="bg-zinc-900/85 border border-white/10 rounded-lg p-4">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <span className="text-[11px] font-display font-bold uppercase tracking-widest text-amber-400">
                    Player 1 (You)
                  </span>
                  <h2 className="font-display font-bold text-xl text-white uppercase">
                    {p1Profile.name}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => p1FileRef.current?.click()}
                  title={`Optional: load ${p1Profile.glbFileName}`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 border border-white/15 text-[11px] text-zinc-200 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{hud.p1CustomGlbName ? 'GLB Loaded' : 'Load .GLB'}</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 mb-3.5">
                {CHARACTER_LIST.map((cid) => {
                  const c = CHARACTER_PROFILES[cid];
                  const active = hud.p1Character === cid;
                  return (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => onSelectCharacters(cid, hud.cpuCharacter)}
                      className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-amber-500/20 border-amber-400 text-white'
                          : 'bg-zinc-950/75 border-white/10 text-zinc-300 hover:border-white/30'
                      }`}
                    >
                      <div
                        className="w-full h-1.5 rounded-full mb-2"
                        style={{ backgroundColor: c.primaryColor }}
                      />
                      <div className="font-display font-bold text-xs uppercase truncate">
                        {c.name}
                      </div>
                      <div className="text-[10px] text-zinc-400 truncate">{c.subtitle}</div>
                    </button>
                  );
                })}
              </div>

              <div className="text-xs text-zinc-300 mb-2.5 flex items-center justify-between">
                <span>{p1Profile.archetype}</span>
                <span className="font-mono text-amber-300 tabular-nums">
                  {p1Profile.maxHealth} HP
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {p1Profile.skills.map((sk) => (
                  <div
                    key={sk.slot}
                    className="bg-zinc-950/80 border border-white/10 rounded p-2 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-display font-bold text-amber-300 uppercase">
                        {sk.name}
                      </span>
                      <span className="font-mono text-[10px] text-zinc-400">{sk.keyHint}</span>
                    </div>
                    <p className="text-zinc-400 mt-0.5 leading-snug">{sk.description}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* CPU Opponent Selection */}
            <div className="bg-zinc-900/85 border border-white/10 rounded-lg p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <span className="text-[11px] font-display font-bold uppercase tracking-widest text-sky-400">
                      CPU Opponent
                    </span>
                    <h2 className="font-display font-bold text-xl text-white uppercase">
                      {cpuProfile.name}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => cpuFileRef.current?.click()}
                    title={`Optional: load ${cpuProfile.glbFileName}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 border border-white/15 text-[11px] text-zinc-200 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{hud.cpuCustomGlbName ? 'GLB Loaded' : 'Load .GLB'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 mb-3.5">
                  {CHARACTER_LIST.map((cid) => {
                    const c = CHARACTER_PROFILES[cid];
                    const active = hud.cpuCharacter === cid;
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => onSelectCharacters(hud.p1Character, cid)}
                        className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-sky-500/20 border-sky-400 text-white'
                            : 'bg-zinc-950/75 border-white/10 text-zinc-300 hover:border-white/30'
                        }`}
                      >
                        <div
                          className="w-full h-1.5 rounded-full mb-2"
                          style={{ backgroundColor: c.primaryColor }}
                        />
                        <div className="font-display font-bold text-xs uppercase truncate">
                          {c.name}
                        </div>
                        <div className="text-[10px] text-zinc-400 truncate">{c.subtitle}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="text-xs text-zinc-300 mb-2.5 flex items-center justify-between">
                  <span>{cpuProfile.archetype}</span>
                  <span className="font-mono text-sky-300 tabular-nums">
                    {cpuProfile.maxHealth} HP
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {cpuProfile.skills.map((sk) => (
                    <div
                      key={sk.slot}
                      className="bg-zinc-950/80 border border-white/10 rounded p-2 text-[11px]"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-display font-bold text-sky-300 uppercase">
                          {sk.name}
                        </span>
                        <span className="font-mono text-[10px] text-zinc-400">{sk.slot}</span>
                      </div>
                      <p className="text-zinc-400 mt-0.5 leading-snug">{sk.description}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between gap-3">
                <span className="text-[11px] text-zinc-400">
                  Live 3D preview active behind panel
                </span>
                <button
                  type="button"
                  onClick={onGoToArenaSelect}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-sm uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Next: Choose Arena</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="h-4" />
      </div>
    );
  }

  if (hud.phase === 'arenaSelect') {
    return (
      <div className="absolute inset-0 z-10 flex flex-col justify-between p-4 md:p-7 pointer-events-none">
        {fileInputs}
        <div className="flex items-center justify-between pointer-events-auto">
          <button
            type="button"
            onClick={onGoToCharSelect}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-zinc-950/90 border border-white/15 text-zinc-200 hover:bg-zinc-900 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back to Fighters</span>
          </button>

          <div className="bg-zinc-950/90 border border-white/15 px-4 py-1.5 rounded-md font-display font-bold text-sm tracking-wider uppercase text-amber-300">
            Step 2 · Choose Battle Arena
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-zinc-950/90 border border-white/15 text-zinc-200 hover:bg-zinc-900 transition-colors cursor-pointer"
          >
            {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>

        <div className="my-auto mx-auto w-full max-w-5xl pointer-events-auto bg-zinc-950/86 border border-white/15 rounded-xl p-5 md:p-6 shadow-2xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-5">
            {ARENA_PROFILES.map((arena) => {
              const active = hud.arenaId === arena.id;
              return (
                <button
                  key={arena.id}
                  type="button"
                  onClick={() => onSelectArena(arena.id)}
                  className={`p-3.5 rounded-lg border text-left transition-all cursor-pointer ${
                    active
                      ? 'bg-zinc-900 border-amber-400 shadow-lg'
                      : 'bg-zinc-950/80 border-white/10 hover:border-white/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span
                      className="inline-flex items-center gap-1 text-[10px] font-display font-bold uppercase tracking-wider"
                      style={{ color: arena.accentColor }}
                    >
                      <MapPin className="w-3 h-3" />
                      {arena.subtitle}
                    </span>
                    <span className="text-[10px] text-zinc-400">{arena.themeOwner}</span>
                  </div>
                  <div className="font-display font-bold text-sm text-white uppercase">
                    {arena.name}
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-400 leading-snug">
                    {arena.description}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-white/10">
            <div className="flex items-center gap-2">
              <span className="text-xs text-zinc-400 font-sans mr-1">CPU Difficulty:</span>
              {(['novice', 'challenger', 'master'] as Difficulty[]).map((diff) => {
                const active = hud.difficulty === diff;
                return (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => onSelectDifficulty(diff)}
                    className={`px-3.5 py-1.5 text-xs font-display font-bold uppercase tracking-wider rounded border transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-500 text-zinc-950 border-amber-400'
                        : 'bg-zinc-900 text-zinc-300 border-white/10 hover:border-white/30'
                    }`}
                  >
                    {diff}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => onStartMatch()}
              className="inline-flex items-center gap-2.5 px-8 py-3 rounded-lg bg-red-600 hover:bg-red-500 active:scale-[0.98] text-white font-display font-bold text-base tracking-wider uppercase transition-all cursor-pointer shadow-lg"
            >
              <Swords className="w-5 h-5" />
              <span>Fight!</span>
            </button>
          </div>
        </div>

        <div className="h-4" />
      </div>
    );
  }

  return (
    <div className="absolute inset-0 z-10 flex flex-col justify-between p-4 md:p-6 pointer-events-none">
      {fileInputs}
      {/* Top Arcade HUD: Health, Guard, Ultimate Meter, Skill Cooldowns, Timer */}
      <div className="w-full max-w-6xl mx-auto">
        <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-3 md:gap-5">
          {/* Player 1 Cluster */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2">
                <span className="font-display font-bold text-sm md:text-lg tracking-wide text-white uppercase truncate max-w-[175px]">
                  {p1Profile.name}
                </span>
                <span className="text-xs font-sans text-amber-400 font-semibold">P1</span>
                <div className="flex items-center gap-1 ml-1" aria-label={`P1 rounds won: ${hud.p1RoundsWon}`}>
                  {[0, 1].map((idx) => (
                    <span
                      key={idx}
                      className={`w-2.5 h-2.5 rotate-45 border ${
                        idx < hud.p1RoundsWon
                          ? 'bg-amber-400 border-amber-200'
                          : 'bg-zinc-900/90 border-white/25'
                      }`}
                    />
                  ))}
                </div>
              </div>
              <span className="font-mono font-bold text-xs md:text-sm text-zinc-200 tabular-nums">
                {Math.ceil(hud.p1Health)}
              </span>
            </div>

            {/* P1 Health Bar */}
            <div className="relative h-5 md:h-6 bg-zinc-950/90 border-2 border-white/25 skew-x-[-14deg] overflow-hidden">
              <div
                className="absolute inset-y-0 right-0 bg-amber-300/90 transition-[width] duration-150"
                style={{ width: `${p1TrailPct}%` }}
              />
              <div
                className="absolute inset-y-0 right-0 bg-gradient-to-l from-red-500 to-red-700"
                style={{ width: `${p1Pct}%` }}
              />
            </div>

            {/* P1 Ultimate Meter */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1 h-2 bg-zinc-950/90 border border-white/20 skew-x-[-14deg] overflow-hidden">
                <div
                  className={`absolute inset-y-0 right-0 transition-[width] duration-100 ${
                    p1MeterPct >= 100 ? 'bg-yellow-300' : 'bg-amber-500'
                  }`}
                  style={{ width: `${p1MeterPct}%` }}
                />
              </div>
              <span className="font-mono text-[10px] font-bold text-amber-300 tabular-nums min-w-[54px] text-right">
                {p1MeterPct >= 100 ? 'ULT RDY' : `${Math.floor(p1MeterPct)}%`}
              </span>
            </div>

            {/* P1 Guard + Skill Cooldown Badges */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-sans text-zinc-400">Guard</span>
                <div className="relative w-16 h-1 bg-zinc-950/85 overflow-hidden rounded-full">
                  <div
                    className={`h-full ${p1GuardPct < 30 ? 'bg-red-400' : 'bg-sky-400'}`}
                    style={{ width: `${p1GuardPct}%` }}
                  />
                </div>
              </div>
              <SkillCooldownPill
                keyLabel="U"
                skillName={p1Profile.skills[1].name}
                cooldown={hud.p1Skill1Cd}
              />
              <SkillCooldownPill
                keyLabel="I"
                skillName={p1Profile.skills[2].name}
                cooldown={hud.p1Skill2Cd}
              />
            </div>

            <div className="min-h-7 flex items-start justify-start pt-0.5">
              {hud.calloutP1 && <CalloutBadge callout={hud.calloutP1} />}
            </div>
          </div>

          {/* Center Round Timer */}
          <div className="flex flex-col items-center bg-zinc-950/92 border-2 border-white/25 px-4 py-1.5 rounded-lg min-w-[88px]">
            <span className="text-[10px] font-display font-bold tracking-widest text-amber-400 uppercase">
              Round {hud.roundNumber}
            </span>
            <span
              className={`font-mono font-extrabold text-3xl md:text-4xl leading-none tabular-nums ${
                hud.timerSeconds <= 15 ? 'text-red-400' : 'text-white'
              }`}
            >
              {String(hud.timerSeconds).padStart(2, '0')}
            </span>
          </div>

          {/* CPU Cluster */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="font-mono font-bold text-xs md:text-sm text-zinc-200 tabular-nums">
                {Math.ceil(hud.cpuHealth)}
              </span>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 mr-1" aria-label={`CPU rounds won: ${hud.cpuRoundsWon}`}>
                  {[0, 1].map((idx) => (
                    <span
                      key={idx}
                      className={`w-2.5 h-2.5 rotate-45 border ${
                        idx < hud.cpuRoundsWon
                          ? 'bg-amber-400 border-amber-200'
                          : 'bg-zinc-900/90 border-white/25'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-xs font-sans text-sky-400 font-semibold">CPU</span>
                <span className="font-display font-bold text-sm md:text-lg tracking-wide text-white uppercase truncate max-w-[175px]">
                  {cpuProfile.name}
                </span>
              </div>
            </div>

            {/* CPU Health Bar */}
            <div className="relative h-5 md:h-6 bg-zinc-950/90 border-2 border-white/25 skew-x-[14deg] overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-amber-300/90 transition-[width] duration-150"
                style={{ width: `${cpuTrailPct}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-blue-500 to-blue-700"
                style={{ width: `${cpuPct}%` }}
              />
            </div>

            {/* CPU Ultimate Meter */}
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-bold text-sky-300 tabular-nums min-w-[54px] text-left">
                {cpuMeterPct >= 100 ? 'ULT RDY' : `${Math.floor(cpuMeterPct)}%`}
              </span>
              <div className="relative flex-1 h-2 bg-zinc-950/90 border border-white/20 skew-x-[14deg] overflow-hidden">
                <div
                  className={`absolute inset-y-0 left-0 transition-[width] duration-100 ${
                    cpuMeterPct >= 100 ? 'bg-yellow-300' : 'bg-sky-400'
                  }`}
                  style={{ width: `${cpuMeterPct}%` }}
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <div className="relative w-16 h-1 bg-zinc-950/85 overflow-hidden rounded-full">
                <div
                  className={`h-full ml-auto ${cpuGuardPct < 30 ? 'bg-red-400' : 'bg-sky-400'}`}
                  style={{ width: `${cpuGuardPct}%` }}
                />
              </div>
              <span className="text-[10px] font-sans text-zinc-400">Guard</span>
            </div>

            <div className="min-h-7 flex items-start justify-end pt-0.5">
              {hud.calloutCpu && <CalloutBadge callout={hud.calloutCpu} />}
            </div>
          </div>
        </div>
      </div>

      {/* Center Arcade Announcer Overlay */}
      <div className="my-auto flex flex-col items-center justify-center text-center pointer-events-none">
        {hud.bannerText && hud.phase !== 'matchEnd' && hud.phase !== 'paused' && (
          <div
            key={hud.bannerText}
            className="animate-arcade-slam px-8 py-4 bg-zinc-950/90 border-y-2 border-amber-400/80 shadow-2xl"
          >
            <div className="font-display font-bold italic text-4xl md:text-6xl tracking-tight text-white uppercase drop-shadow">
              {hud.bannerText}
            </div>
            {hud.bannerSubtext && (
              <div className="mt-1 font-display font-semibold text-xs md:text-base tracking-widest text-amber-300 uppercase">
                {hud.bannerSubtext}
              </div>
            )}
          </div>
        )}

        {(hud.phase === 'paused' || hud.phase === 'matchEnd') && (
          <div className="pointer-events-auto w-full max-w-2xl bg-zinc-950/94 border border-white/15 rounded-xl p-6 md:p-8 shadow-2xl">
            <h2 className="font-display font-bold text-3xl md:text-4xl text-white uppercase">
              {hud.phase === 'paused'
                ? 'Match Paused'
                : hud.winner === 'p1'
                  ? `Victory — ${p1Profile.name} Wins`
                  : hud.winner === 'cpu'
                    ? `Defeat — ${cpuProfile.name} Wins`
                    : 'Draw Match'}
            </h2>
            <p className="mt-1 text-sm text-zinc-400 font-sans">
              {hud.phase === 'paused'
                ? `Round ${hud.roundNumber} · Difficulty: ${hud.difficulty}`
                : `Final Score ${hud.p1RoundsWon} - ${hud.cpuRoundsWon}`}
            </p>

            <div className="mt-5">
              <ControlsGrid p1Char={hud.p1Character} />
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {hud.phase === 'paused' && (
                <button
                  type="button"
                  onClick={onTogglePause}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-sm uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Resume</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onStartMatch()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-display font-bold text-sm uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Rematch</span>
              </button>

              <button
                type="button"
                onClick={onGoToCharSelect}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-white/15 font-display font-bold text-sm uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Users className="w-4 h-4" />
                <span>Change Fighters</span>
              </button>

              <button
                type="button"
                onClick={onReturnToTitle}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-white/10 font-display font-bold text-sm uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Title</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Compact Action Bar */}
      <div className="w-full max-w-6xl mx-auto flex items-center justify-between gap-4 pointer-events-auto">
        <div className="hidden sm:flex items-center gap-2 bg-zinc-950/88 border border-white/12 px-3 py-1.5 rounded-md text-xs text-zinc-300 font-sans">
          <Gamepad2 className="w-3.5 h-3.5 text-zinc-400" />
          <span>{hud.gamepadConnected ? 'USB Gamepad' : 'Keyboard'}</span>
          <span aria-hidden="true" className="text-zinc-600">·</span>
          <span className="text-zinc-400">
            J-J-J Combo · K Heavy · U {p1Profile.skills[1].name} · I {p1Profile.skills[2].name} · L {p1Profile.skills[3].name}
          </span>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-zinc-950/88 border border-white/15 text-zinc-200 hover:bg-zinc-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {hud.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span>{hud.muted ? 'Muted' : 'Sound'}</span>
          </button>

          <button
            type="button"
            onClick={onTogglePause}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-zinc-950/88 border border-white/15 text-zinc-200 hover:bg-zinc-900 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Pause className="w-3.5 h-3.5" />
            <span>Pause</span>
          </button>
        </div>
      </div>
    </div>
  );
};
