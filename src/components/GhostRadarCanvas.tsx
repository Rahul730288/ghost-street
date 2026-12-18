import type { RadarSignal } from "@/lib/api";

interface GhostRadarCanvasProps {
  signals: RadarSignal[];
  selectedId: string | null;
  onSelectSignal: (signal: RadarSignal) => void;
  headingDegrees: number | null;
  scanning: boolean;
  demoMode: boolean;
  statusLabel?: string;
}

const RING_RADII = [42, 82, 122, 162];

function signalColor(state: RadarSignal["state"]) {
  switch (state) {
    case "discovery_range":
      return "#7FA650"; // Acid green: <= 25m ready to reveal
    case "very_close":
      return "#C85A32"; // Rust orange: rapid pulse
    case "approaching":
      return "#E5A93B"; // Signal amber: warming
    default:
      return "#8E9289"; // Faint ash
  }
}

export function GhostRadarCanvas({
  signals,
  selectedId,
  onSelectSignal,
  headingDegrees,
  scanning,
  demoMode,
  statusLabel,
}: GhostRadarCanvasProps) {
  const cx = 200;
  const cy = 200;
  const compassOffset = headingDegrees ?? 0;

  return (
    <div className="relative mx-auto w-full max-w-[420px] aspect-square select-none">
      <svg
        viewBox="0 0 400 400"
        role="img"
        aria-label="Invisible Ghost Street acoustic radar showing coarse directional echoes without map pins"
        className="w-full h-full overflow-visible"
      >
        <defs>
          <radialGradient id="radarField" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#C85A32" stopOpacity="0.14" />
            <stop offset="45%" stopColor="#181B19" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#0A0B0A" stopOpacity="0.95" />
          </radialGradient>
          <linearGradient id="sweepGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#E5A93B" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#E5A93B" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Outer Dial */}
        <circle cx={cx} cy={cy} r={178} fill="url(#radarField)" stroke="#262A27" strokeWidth="1.5" />

        {/* Concentric Distance Rings */}
        {RING_RADII.map((r, i) => (
          <circle
            key={r}
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={i === 0 ? "#7FA650" : "#2B302C"}
            strokeOpacity={i === 0 ? 0.55 : 0.85}
            strokeWidth={i === 0 ? 1.25 : 1}
            strokeDasharray={i === 1 || i === 3 ? "4 4" : undefined}
          />
        ))}

        {/* Crosshair Axes */}
        <line x1={cx} y1={24} x2={cx} y2={376} stroke="#1F2420" strokeWidth="1" />
        <line x1={24} y1={cy} x2={376} y2={cy} stroke="#1F2420" strokeWidth="1" />

        {/* Cardinal Compass Markers (rotate cleanly when device compass is active) */}
        <g transform={`rotate(${-compassOffset} ${cx} ${cy})`}>
          {[
            { label: "N", x: cx, y: 15 },
            { label: "E", x: 386, y: cy + 4 },
            { label: "S", x: cx, y: 393 },
            { label: "W", x: 14, y: cy + 4 },
          ].map((dir) => (
            <text
              key={dir.label}
              x={dir.x}
              y={dir.y}
              textAnchor="middle"
              className="fill-[#8E9289] font-mono text-[11px]"
            >
              {dir.label}
            </text>
          ))}
        </g>

        {/* Sweeping Acoustic Beam */}
        {scanning && (
          <g className="radar-sweep">
            <path
              d={`M ${cx} ${cy} L ${cx} ${cy - 162} A 162 162 0 0 1 ${cx + 114} ${cy - 114} Z`}
              fill="url(#sweepGrad)"
            />
            <line
              x1={cx}
              y1={cy}
              x2={cx}
              y2={cy - 162}
              stroke="#E5A93B"
              strokeOpacity="0.6"
              strokeWidth="1.25"
            />
          </g>
        )}

        {/* Ring labels */}
        <text x={cx + 6} y={cy - 44} className="fill-[#7FA650] font-mono text-[9px] opacity-80">
          25m
        </text>
        <text x={cx + 6} y={cy - 84} className="fill-[#8E9289] font-mono text-[9px] opacity-70">
          75m
        </text>
        <text x={cx + 6} y={cy - 124} className="fill-[#8E9289] font-mono text-[9px] opacity-70">
          250m
        </text>

        {/* Coarse Echo Blips */}
        {signals.map((sig, idx) => {
          const relativeAngle = ((sig.coarseSector.angleDeg - compassOffset) * Math.PI) / 180;
          // Radial distance inversely mapped from signalStrength
          const radiusPx =
            sig.state === "discovery_range"
              ? 24 + (idx % 3) * 5
              : Math.max(46, Math.min(156, 165 - sig.signalStrength * 125));
          const bx = cx + Math.sin(relativeAngle) * radiusPx;
          const by = cy - Math.cos(relativeAngle) * radiusPx;
          const color = signalColor(sig.state);
          const isSelected = selectedId === sig.id;

          return (
            <g
              key={sig.id}
              transform={`translate(${bx}, ${by})`}
              onClick={() => onSelectSignal(sig)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectSignal(sig);
                }
              }}
              tabIndex={0}
              role="button"
              aria-label={`${sig.title} — ${sig.coarseSector.label}, ${sig.bandLabel}`}
              className="cursor-pointer focus:outline-none"
            >
              {(sig.state === "discovery_range" || sig.state === "very_close") && (
                <circle
                  cx={0}
                  cy={0}
                  r={12}
                  fill="none"
                  stroke={color}
                  strokeWidth="1.4"
                  className={sig.state === "discovery_range" ? "signal-pulse-fast" : "signal-pulse"}
                />
              )}
              {isSelected && (
                <circle cx={0} cy={0} r={14} fill="none" stroke="#EDEAE0" strokeWidth="1.25" strokeDasharray="3 2" />
              )}
              <circle cx={0} cy={0} r={sig.withinDiscoveryRange ? 7 : 5.5} fill={color} />
            </g>
          );
        })}

        {/* User Listener Position Center */}
        <circle cx={cx} cy={cy} r={5} fill="#EDEAE0" />
        <circle cx={cx} cy={cy} r={9} fill="none" stroke="#EDEAE0" strokeOpacity="0.35" strokeWidth="1" />
      </svg>

      {/* Subtle status overlay pill */}
      <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-full border border-[#262A27] bg-[#0A0B0A]/90 px-3 py-1 text-[11px] font-mono-tech text-[#EDEAE0]">
        <span
          className={`h-2 w-2 rounded-full ${
            demoMode ? "bg-[#E5A93B]" : scanning ? "bg-[#7FA650]" : "bg-[#8E9289]"
          }`}
        />
        <span>{statusLabel || (demoMode ? "DEMO SIGNAL FIELD" : scanning ? "LISTENING TO STREET" : "STANDBY")}</span>
      </div>
    </div>
  );
}
