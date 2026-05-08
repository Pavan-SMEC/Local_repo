import { motion } from "framer-motion";

interface Props {
  value: number; // 0..100
  size?: number;
  label?: string;
  thickness?: number;
}

function colorFor(v: number): string {
  if (v >= 70) return "#10B981";
  if (v >= 45) return "#F59E0B";
  return "#F43F5E";
}

export function Gauge({ value, size = 160, label, thickness = 12 }: Props) {
  const v = Math.max(0, Math.min(100, value));
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const stroke = colorFor(v);
  return (
    <div
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id="gauge-grad" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0%" stopColor="#7C3AED" />
            <stop offset="100%" stopColor="#06B6D4" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={thickness}
          fill="none"
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="url(#gauge-grad)"
          strokeWidth={thickness}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={c}
          initial={false}
          animate={{ strokeDashoffset: c - (c * v) / 100 }}
          transition={{ type: "spring", stiffness: 60, damping: 16 }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div
          className="num text-4xl font-semibold"
          style={{ color: stroke }}
        >
          {Math.round(v)}
          <span className="text-base text-muted ml-0.5">%</span>
        </div>
        {label ? (
          <div className="text-xs text-muted mt-1">{label}</div>
        ) : null}
      </div>
    </div>
  );
}
