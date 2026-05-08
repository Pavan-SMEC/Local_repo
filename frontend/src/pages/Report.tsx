import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Download,
  Printer,
  TrendingUp,
  TrendingDown,
  Sparkles,
  Users,
  Clock,
} from "lucide-react";
import { toast } from "sonner";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
} from "recharts";
import { Logo } from "../components/Logo";
import { api, type SessionReport } from "../lib/api";
import { hostStore } from "../lib/storage";

const PALETTE = [
  "#7C3AED",
  "#06B6D4",
  "#10B981",
  "#F59E0B",
  "#F43F5E",
  "#A78BFA",
  "#22D3EE",
  "#34D399",
  "#FBBF24",
  "#FB7185",
];

function fmtTime(t: number): string {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function fmtDuration(s: number): string {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}m ${sec}s`;
}

export function Report() {
  const { room = "" } = useParams();
  const nav = useNavigate();
  const creds = hostStore.get(room);
  const [report, setReport] = useState<SessionReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!creds) {
      toast.error("Host token not found");
      nav("/");
      return;
    }
    let attempts = 0;
    const tryLoad = async () => {
      try {
        const r = await api.getReport(room, creds.host_token);
        setReport(r);
      } catch (e: any) {
        attempts++;
        if (attempts < 5 && /409/.test(String(e))) {
          // Session not ended yet — backend race. Retry briefly.
          setTimeout(tryLoad, 600);
          return;
        }
        setError(String(e));
      }
    };
    tryLoad();
  }, [room, creds, nav]);

  if (!creds) return null;

  if (error) {
    return (
      <main className="min-h-screen px-6 py-6">
        <div className="max-w-3xl mx-auto card p-10 text-center">
          <div className="text-danger text-lg">Could not load report</div>
          <div className="text-muted text-sm mt-2">{error}</div>
          <Link to="/" className="btn-ghost mt-6 inline-flex">
            <ArrowLeft className="h-4 w-4" /> Home
          </Link>
        </div>
      </main>
    );
  }

  if (!report) {
    return (
      <main className="min-h-screen px-6 py-6 flex items-center justify-center">
        <div className="card p-10 text-center">
          <div className="font-display text-xl">Compiling your insights…</div>
          <div className="text-muted text-sm mt-2">
            Crunching attention samples from every participant.
          </div>
        </div>
      </main>
    );
  }

  return <ReportView report={report} room={room} />;
}

function ReportView({
  report,
  room,
}: {
  report: SessionReport;
  room: string;
}) {
  const creds = hostStore.get(room)!;

  const aggData = useMemo(
    () =>
      report.aggregate_timeline.map((s) => ({
        t: s.t,
        label: fmtTime(s.t),
        score: s.score,
      })),
    [report]
  );

  const perParticipantData = useMemo(() => {
    // Build merged dataset keyed by t, with one column per participant
    const tSet = new Set<number>();
    for (const p of report.participants)
      for (const s of p.samples) tSet.add(Math.round(s.t));
    const ts = Array.from(tSet).sort((a, b) => a - b);
    return ts.map((t) => {
      const row: Record<string, number | string> = { t, label: fmtTime(t) };
      for (const p of report.participants) {
        const closest = p.samples.reduce<{
          d: number;
          v: number | null;
        }>(
          (acc, s) => {
            const d = Math.abs(s.t - t);
            return d < acc.d ? { d, v: s.score } : acc;
          },
          { d: Infinity, v: null }
        );
        if (closest.v !== null) row[p.participant_id] = closest.v;
      }
      return row;
    });
  }, [report]);

  const sortedByScore = useMemo(
    () => [...report.participants].sort((a, b) => b.avg_score - a.avg_score),
    [report]
  );
  const top = sortedByScore[0];
  const bottom = sortedByScore[sortedByScore.length - 1];

  // Heatmap data: bin samples per participant into N time buckets
  const heatmap = useMemo(() => {
    const N = 24;
    const dur = Math.max(1, report.duration_sec);
    const bin = dur / N;
    return report.participants.map((p) => {
      const cells = new Array(N).fill(null) as (number | null)[];
      const sums = new Array(N).fill(0);
      const counts = new Array(N).fill(0);
      for (const s of p.samples) {
        const i = Math.min(N - 1, Math.floor(s.t / bin));
        sums[i] += s.score;
        counts[i] += 1;
      }
      for (let i = 0; i < N; i++) {
        cells[i] = counts[i] ? sums[i] / counts[i] : null;
      }
      return { id: p.participant_id, name: p.name, cells };
    });
  }, [report]);

  async function downloadCsv() {
    try {
      await api.downloadCsv(room, creds.host_token);
    } catch (e: any) {
      toast.error("Download failed", { description: String(e) });
    }
  }

  return (
    <motion.main
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="min-h-screen px-6 py-6 print:bg-white print:text-black"
    >
      <header className="max-w-7xl mx-auto flex items-center justify-between print:hidden">
        <Logo />
        <div className="flex items-center gap-2">
          <button onClick={downloadCsv} className="btn-ghost">
            <Download className="h-4 w-4" /> CSV
          </button>
          <button onClick={() => window.print()} className="btn-ghost">
            <Printer className="h-4 w-4" /> Print / PDF
          </button>
          <Link to="/" className="btn-ghost">
            <ArrowLeft className="h-4 w-4" /> Home
          </Link>
        </div>
      </header>

      <section className="max-w-7xl mx-auto pt-10">
        <div className="grid lg:grid-cols-[1.2fr_1fr] gap-6">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="card p-8 relative overflow-hidden"
          >
            <div className="text-xs uppercase tracking-widest text-muted">
              Overall retention
            </div>
            <div className="mt-4 flex items-end gap-4 flex-wrap">
              <BigNumber value={report.overall_avg} />
              <div className="pb-2">
                <div className="font-display text-2xl">
                  {report.overall_label}
                </div>
                <div className="text-sm text-muted mt-1">
                  {report.title || `Room ${report.room_code}`}
                </div>
              </div>
            </div>
            <div className="mt-6 flex items-center gap-6 text-sm text-muted flex-wrap">
              <span className="flex items-center gap-2">
                <Clock className="h-4 w-4" /> {fmtDuration(report.duration_sec)}
              </span>
              <span className="flex items-center gap-2">
                <Users className="h-4 w-4" /> {report.participant_count}{" "}
                participants
              </span>
              <span className="num">Code: {report.room_code}</span>
            </div>
          </motion.div>

          <div className="grid gap-4">
            {top ? (
              <PerformerCard
                kind="top"
                name={top.name}
                value={top.avg_score}
                attentive={top.attentive_pct}
              />
            ) : null}
            {bottom && bottom !== top ? (
              <PerformerCard
                kind="bottom"
                name={bottom.name}
                value={bottom.avg_score}
                attentive={bottom.attentive_pct}
              />
            ) : null}
          </div>
        </div>

        {/* Insights */}
        {report.insights.length ? (
          <div className="mt-6 grid md:grid-cols-3 gap-4">
            {report.insights.map((ins, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 * i }}
                className="card p-5"
              >
                <div className="flex items-start gap-3">
                  <div className="h-8 w-8 rounded-lg bg-grad-soft flex items-center justify-center text-violet-200">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div className="text-sm text-fg/90">{ins.message}</div>
                </div>
              </motion.div>
            ))}
          </div>
        ) : null}

        {/* Aggregate timeline */}
        <div className="mt-6 card p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="font-display text-lg font-semibold">
                Engagement over time
              </div>
              <div className="text-xs text-muted">
                Average attention across all participants
              </div>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={aggData}>
                <defs>
                  <linearGradient id="agg-fill" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#7C3AED" stopOpacity={0.6} />
                    <stop offset="100%" stopColor="#06B6D4" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="agg-line" x1="0" x2="1" y1="0" y2="0">
                    <stop offset="0%" stopColor="#7C3AED" />
                    <stop offset="100%" stopColor="#06B6D4" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis
                  dataKey="label"
                  stroke="rgba(255,255,255,0.4)"
                  tick={{ fontSize: 12 }}
                />
                <YAxis
                  domain={[0, 100]}
                  stroke="rgba(255,255,255,0.4)"
                  tick={{ fontSize: 12 }}
                />
                <Tooltip
                  contentStyle={{
                    background: "rgba(17,22,42,0.95)",
                    border: "1px solid rgba(255,255,255,0.1)",
                    borderRadius: 12,
                  }}
                  labelStyle={{ color: "#E6E9F2" }}
                />
                <Area
                  type="monotone"
                  dataKey="score"
                  stroke="url(#agg-line)"
                  strokeWidth={3}
                  fill="url(#agg-fill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Per-participant chart */}
        <div className="mt-6 card p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="font-display text-lg font-semibold">
                Per-participant attention
              </div>
              <div className="text-xs text-muted">
                Hover to see individual scores at each moment
              </div>
            </div>
          </div>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={perParticipantData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis
                  dataKey="label"
                  stroke="rgba(255,255,255,0.4)"
                  tick={{ fontSize: 12 }}
                />
                <YAxis
                  domain={[0, 100]}
                  stroke="rgba(255,255,255,0.4)"
                  tick={{ fontSize: 12 }}
                />
                <Tooltip
                  contentStyle={{
                    background: "rgba(17,22,42,0.95)",
                    border: "1px solid rgba(255,255,255,0.1)",
                    borderRadius: 12,
                  }}
                />
                <Legend wrapperStyle={{ paddingTop: 12 }} />
                {report.participants.map((p, i) => (
                  <Line
                    key={p.participant_id}
                    type="monotone"
                    dataKey={p.participant_id}
                    name={p.name}
                    stroke={PALETTE[i % PALETTE.length]}
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Heatmap */}
        <div className="mt-6 card p-6 overflow-x-auto">
          <div className="font-display text-lg font-semibold mb-1">
            Distraction heatmap
          </div>
          <div className="text-xs text-muted mb-5">
            Greener = more attentive. Empty cells = no data in that interval.
          </div>
          <div className="min-w-[640px]">
            {heatmap.map((row) => (
              <div
                key={row.id}
                className="flex items-center gap-3 mb-1.5"
              >
                <div className="w-32 truncate text-sm">{row.name}</div>
                <div className="flex-1 grid grid-cols-24 gap-1">
                  {row.cells.map((v, i) => (
                    <HeatCell key={i} value={v} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Leaderboard */}
        <div className="mt-6 card p-6">
          <div className="font-display text-lg font-semibold mb-4">
            Participant leaderboard
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-muted text-xs uppercase tracking-wider">
                <tr>
                  <th className="text-left py-2 pr-4">Participant</th>
                  <th className="text-left py-2 pr-4">Avg attention</th>
                  <th className="text-left py-2 pr-4">Time attentive</th>
                  <th className="text-left py-2 pr-4">Distraction events</th>
                </tr>
              </thead>
              <tbody>
                {sortedByScore.map((p, i) => (
                  <tr
                    key={p.participant_id}
                    className="border-t border-white/5"
                  >
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-3">
                        <div
                          className="h-8 w-8 rounded-full flex items-center justify-center text-xs font-semibold"
                          style={{
                            background: `linear-gradient(135deg, ${PALETTE[i % PALETTE.length]}, ${PALETTE[(i + 3) % PALETTE.length]})`,
                          }}
                        >
                          {p.name.slice(0, 1).toUpperCase()}
                        </div>
                        <div>
                          <div className="font-medium">{p.name}</div>
                          <div className="text-xs text-muted">
                            {p.samples.length} samples
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2">
                        <div className="num text-lg">
                          {p.avg_score.toFixed(0)}
                        </div>
                        <div className="w-32 h-2 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full bg-grad-primary"
                            style={{ width: `${p.avg_score}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-4 num">
                      {p.attentive_pct.toFixed(0)}%
                    </td>
                    <td className="py-3 pr-4 num">{p.distraction_events}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <footer className="max-w-7xl mx-auto py-10 text-center text-xs text-muted">
          Generated by Focal · {new Date().toLocaleString()}
        </footer>
      </section>
    </motion.main>
  );
}

function BigNumber({ value }: { value: number }) {
  return (
    <motion.div
      initial={{ scale: 0.8, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 120, damping: 14 }}
      className="num text-7xl md:text-8xl font-semibold gradient-text leading-none"
    >
      {value.toFixed(0)}
      <span className="text-3xl text-muted ml-1">%</span>
    </motion.div>
  );
}

function PerformerCard({
  kind,
  name,
  value,
  attentive,
}: {
  kind: "top" | "bottom";
  name: string;
  value: number;
  attentive: number;
}) {
  const isTop = kind === "top";
  return (
    <motion.div
      initial={{ opacity: 0, x: 12 }}
      animate={{ opacity: 1, x: 0 }}
      className="card p-5 flex items-center gap-4"
    >
      <div
        className={`h-12 w-12 rounded-xl flex items-center justify-center ${
          isTop ? "bg-success/15 text-success" : "bg-warning/15 text-warning"
        }`}
      >
        {isTop ? (
          <TrendingUp className="h-5 w-5" />
        ) : (
          <TrendingDown className="h-5 w-5" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-xs text-muted">
          {isTop ? "Most engaged" : "Needs attention"}
        </div>
        <div className="font-medium truncate">{name}</div>
      </div>
      <div className="text-right">
        <div className="num text-2xl font-semibold">{value.toFixed(0)}%</div>
        <div className="text-xs text-muted">{attentive.toFixed(0)}% attentive</div>
      </div>
    </motion.div>
  );
}

function HeatCell({ value }: { value: number | null }) {
  if (value === null) {
    return <div className="h-6 rounded bg-white/[0.03]" />;
  }
  // Map 0..100 to color from danger -> warning -> success
  let color: string;
  if (value >= 70) color = "rgba(16,185,129,";
  else if (value >= 45) color = "rgba(245,158,11,";
  else color = "rgba(244,63,94,";
  const alpha = 0.25 + (value / 100) * 0.75;
  return (
    <div
      className="h-6 rounded"
      title={`${value.toFixed(0)}`}
      style={{ background: `${color}${alpha})` }}
    />
  );
}
