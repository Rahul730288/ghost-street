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
      return "#149E63"; // Emerald: <= 25m ready to play
    case "very_close":
      return "#F0502E"; // Solar coral: getting close
    case "approaching":
      return "#2063F0"; // Cobalt: approaching
    default:
      return "#84838E"; // Soft slate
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
    <div className="relative mx-auto w-full max-w-[380px] aspect-square select-none">
      <svg
        viewBox="0 0 400 400"
        role="img"
        aria-label="Sooril acoustic radar showing coarse directional voices without map pins"
        className="w-full h-full overflow-visible"
      >
        <defs>
          <radialGradient id="soorilRadarBg" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#F0502E" stopOpacity="0.14" />
            <stop offset="65%" stopColor="#F0502E" stopOpacity="0.03" />
            <stop offset="100%" stopColor="#17161C" stopOpacity="0.05" />
          </radialGradient>
          <linearGradient id="soorilSweepGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F0502E" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#F0502E" stopOpacity="0" />
          </linearGradient>
        </defs>

        <circle cx={cx} cy={cy} r={178} fill="url(#soorilRadarBg)" stroke="var(--border-strong)" strokeWidth="1.5" />

        {RING_RADII.map((r, i) => (
          <circle
            key={r}
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={i === 0 ? "#149E63" : "var(--border-strong)"}
            strokeOpacity={i === 0 ? 0.6 : 0.75}
            strokeWidth={i === 0 ? 1.5 : 1}
            strokeDasharray={i === 1 || i === 3 ? "4 4" : undefined}
          />
        ))}

        <line x1={cx} y1={24} x2={cx} y2={376} stroke="var(--border-soft)" strokeWidth="1" />
        <line x1={24} y1={cy} x2={376} y2={cy} stroke="var(--border-soft)" strokeWidth="1" />

        <g transform={`rotate(${-compassOffset} ${cx} ${cy})`}>
          {[
            { label: "N", x: cx, y: 14 },
            { label: "E", x: 386, y: cy + 4 },
            { label: "S", x: cx, y: 393 },
            { label: "W", x: 14, y: cy + 4 },
          ].map((dir) => (
            <text
              key={dir.label}
              x={dir.x}
              y={dir.y}
              textAnchor="middle"
              className="fill-[var(--ink-secondary)] font-semibold text-[11px]"
            >
              {dir.label}
            </text>
          ))}
        </g>

        {scanning && (
          <g className="radar-sweep">
            <path
              d={`M ${cx} ${cy} L ${cx} ${cy - 162} A 162 162 0 0 1 ${cx + 114} ${cy - 114} Z`}
              fill="url(#soorilSweepGrad)"
            />
            <line
              x1={cx}
              y1={cy}
              x2={cx}
              y2={cy - 162}
              stroke="#F0502E"
              strokeOpacity="0.65"
              strokeWidth="1.5"
            />
          </g>
        )}

        <text x={cx + 6} y={cy - 44} className="fill-[#149E63] font-semibold text-[10px]">
          25m
        </text>
        <text x={cx + 6} y={cy - 84} className="fill-[var(--ink-muted)] font-medium text-[9px]">
          75m
        </text>
        <text x={cx + 6} y={cy - 124} className="fill-[var(--ink-muted)] font-medium text-[9px]">
          250m
        </text>

        {signals.map((sig, idx) => {
          const relativeAngle = ((sig.coarseSector.angleDeg - compassOffset) * Math.PI) / 180;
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
                  strokeWidth="1.5"
                  className={sig.state === "discovery_range" ? "signal-pulse-fast" : "signal-pulse"}
                />
              )}
              {isSelected && (
                <circle cx={0} cy={0} r={14} fill="none" stroke="var(--ink-primary)" strokeWidth="1.5" strokeDasharray="3 2" />
              )}
              <circle cx={0} cy={0} r={sig.withinDiscoveryRange ? 7.5 : 6} fill={color} />
            </g>
          );
        })}

        <circle cx={cx} cy={cy} r={6} fill="var(--ink-primary)" />
        <circle cx={cx} cy={cy} r={10} fill="none" stroke="var(--ink-primary)" strokeOpacity="0.28" strokeWidth="1.2" />
      </svg>

      <div className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-full sooril-glass px-3 py-1 text-[11px] font-semibold text-[var(--ink-primary)] whitespace-nowrap">
        <span
          className={`h-2 w-2 rounded-full ${
            demoMode ? "bg-[#F0502E]" : scanning ? "bg-[#149E63]" : "bg-[#84838E]"
          }`}
        />
        <span>{statusLabel || (demoMode ? "DEMO SIGNAL FIELD" : scanning ? "Listening nearby" : "Standby")}</span>
      </div>
    </div>
  );
}
