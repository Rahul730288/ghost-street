import type { RadarSignal } from "@/lib/api";

interface GhostRadarCanvasProps {
  signals: RadarSignal[];
  selectedId: string | null;
  onSelectSignal: (signal: RadarSignal) => void;
  headingDegrees: number | null;
  scanning: boolean;
  demoMode: boolean;
  statusLabel?: string;
  userLabel?: string;
}

const RING_RADII = [42, 82, 122, 162];

function signalColor(state: RadarSignal["state"]) {
  switch (state) {
    case "discovery_range":
      return "#16A357";
    case "very_close":
      return "#4CC780";
    case "approaching":
      return "#7FE3A7";
    default:
      return "#8BA396";
  }
}

function getSignalCoords(
  sig: RadarSignal,
  idx: number,
  cx: number,
  cy: number,
  compassOffset: number
) {
  const relativeAngle = ((sig.coarseSector.angleDeg - compassOffset) * Math.PI) / 180;
  const radiusPx =
    sig.state === "discovery_range"
      ? 24 + (idx % 3) * 5
      : Math.max(46, Math.min(156, 165 - sig.signalStrength * 125));
  return {
    bx: cx + Math.sin(relativeAngle) * radiusPx,
    by: cy - Math.cos(relativeAngle) * radiusPx,
    radiusPx,
    relativeAngle,
  };
}

export function GhostRadarCanvas({
  signals,
  selectedId,
  onSelectSignal,
  headingDegrees,
  scanning,
  demoMode,
  statusLabel,
  userLabel = "YOU",
}: GhostRadarCanvasProps) {
  const cx = 200;
  const cy = 200;
  const compassOffset = headingDegrees ?? 0;

  const placedSignals = signals.map((sig, idx) => ({
    sig,
    ...getSignalCoords(sig, idx, cx, cy, compassOffset),
  }));

  const selectedEntry =
    placedSignals.find((entry) => entry.sig.id === selectedId) || placedSignals[0] || null;

  return (
    <div className="relative mx-auto w-full max-w-[380px] aspect-square select-none">
      <svg
        viewBox="0 0 400 400"
        role="img"
        aria-label="Vanrah vem scanner showing coarse directional vems without map pins"
        className="w-full h-full overflow-visible"
      >
        <defs>
          <radialGradient id="soorilRadarBg" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#B4F0CB" stopOpacity="0.48" />
            <stop offset="65%" stopColor="#E5F7EC" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.1" />
          </radialGradient>
          <linearGradient id="soorilSweepGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#16A357" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#B4F0CB" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="vanrahFacingCone" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#16A357" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#16A357" stopOpacity="0" />
          </linearGradient>
          <marker
            id="vanrahTargetArrow"
            viewBox="0 0 10 10"
            refX="7"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#16A357" />
          </marker>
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
            strokeOpacity={i === 0 ? 0.65 : 0.75}
            strokeWidth={i === 0 ? 1.75 : 1}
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

        {/* Forward sight cone showing which way you are facing when compass is available */}
        {headingDegrees !== null && (
          <path
            d={`M ${cx} ${cy} L ${cx - 42} ${cy - 92} A 100 100 0 0 1 ${cx + 42} ${cy - 92} Z`}
            fill="url(#vanrahFacingCone)"
          />
        )}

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
              stroke="#16A357"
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

        {/* Direct path line & arrow from YOU -> selected target vem */}
        {selectedEntry && selectedEntry.radiusPx > 14 && (
          <line
            x1={cx + Math.sin(selectedEntry.relativeAngle) * 14}
            y1={cy - Math.cos(selectedEntry.relativeAngle) * 14}
            x2={cx + Math.sin(selectedEntry.relativeAngle) * Math.max(18, selectedEntry.radiusPx - 12)}
            y2={cy - Math.cos(selectedEntry.relativeAngle) * Math.max(18, selectedEntry.radiusPx - 12)}
            stroke="#16A357"
            strokeWidth="2.2"
            strokeDasharray="5 4"
            strokeLinecap="round"
            markerEnd="url(#vanrahTargetArrow)"
          />
        )}

        {placedSignals.map(({ sig, bx, by }) => {
          const color = signalColor(sig.state);
          const isSelected = selectedEntry?.sig.id === sig.id;
          const distText = typeof sig.approxMeters === "number" ? `${sig.approxMeters}m` : "";
          const labelY = by > 52 ? by - 14 : by + 22;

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
              {(sig.state === "discovery_range" || sig.state === "very_close" || isSelected) && (
                <circle
                  cx={0}
                  cy={0}
                  r={isSelected ? 15 : 12}
                  fill="none"
                  stroke={color}
                  strokeWidth="1.5"
                  className={sig.state === "discovery_range" ? "signal-pulse-fast" : "signal-pulse"}
                />
              )}
              {isSelected && (
                <circle cx={0} cy={0} r={14} fill="none" stroke="var(--ink-primary)" strokeWidth="1.6" strokeDasharray="3 2" />
              )}
              <circle cx={0} cy={0} r={isSelected ? 8 : sig.withinDiscoveryRange ? 7.5 : 5.5} fill={color} />

              {distText && (
                <g transform={`translate(0, ${labelY - by})`}>
                  {isSelected && (
                    <rect
                      x={-26}
                      y={-10}
                      width={52}
                      height={15}
                      rx={7.5}
                      fill="var(--bg-surface-solid)"
                      stroke="#16A357"
                      strokeWidth="1"
                    />
                  )}
                  <text
                    x={0}
                    y={isSelected ? 1 : 0}
                    textAnchor="middle"
                    className={
                      isSelected
                        ? "fill-[var(--ink-primary)] font-bold text-[9.5px]"
                        : "fill-[var(--ink-secondary)] font-semibold text-[8.5px]"
                    }
                  >
                    {isSelected ? `${distText} ${sig.coarseSector.label}` : distText}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* YOU (Current Position Marker at Center) */}
        <g aria-label="Your current position">
          <circle cx={cx} cy={cy} r={14} fill="#16A357" fillOpacity="0.16" />
          <circle cx={cx} cy={cy} r={8.5} fill="var(--ink-primary)" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx={cx} cy={cy} r={2.8} fill="#6EE7A2" />
          <rect
            x={cx - 18}
            y={cy + 12}
            width={36}
            height={15}
            rx={7.5}
            fill="var(--ink-primary)"
          />
          <text
            x={cx}
            y={cy + 22.5}
            textAnchor="middle"
            className="fill-[var(--bg-surface-solid)] font-extrabold text-[9px] tracking-wider"
          >
            {userLabel}
          </text>
        </g>
      </svg>

      <div className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-full sooril-glass px-3 py-1 text-[11px] font-semibold text-[var(--ink-primary)] whitespace-nowrap">
        <span
          className={`h-2 w-2 rounded-full ${
            demoMode ? "bg-[#16A357]" : scanning ? "bg-[#4CC780]" : "bg-[#8BA396]"
          }`}
        />
        <span>{statusLabel || (demoMode ? "Demo Mode" : scanning ? "Listening nearby" : "Standby")}</span>
      </div>
    </div>
  );
}
