import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Users,
  Square,
  Clock,
  Activity,
  Wifi,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";
import { Logo } from "../components/Logo";
import { Gauge } from "../components/Gauge";
import { Sparkline } from "../components/Sparkline";
import { api } from "../lib/api";
import { hostStore } from "../lib/storage";
import { WSClient } from "../lib/ws";

interface ParticipantState {
  id: string;
  name: string;
  score: number;
  state: "engaged" | "distracted" | "away";
  connected: boolean;
  history: number[];
}

function fmtDuration(s: number): string {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
}

function stateMeta(s: string) {
  if (s === "engaged")
    return { label: "Engaged", color: "text-success", dot: "bg-success" };
  if (s === "distracted")
    return { label: "Distracted", color: "text-warning", dot: "bg-warning" };
  return { label: "Away", color: "text-danger", dot: "bg-danger" };
}

export function HostDashboard() {
  const { room = "" } = useParams();
  const nav = useNavigate();
  const creds = hostStore.get(room);
  const [participants, setParticipants] = useState<Record<string, ParticipantState>>({});
  const [aggregate, setAggregate] = useState({ avg: 0, connected: 0, total: 0 });
  const [aggHistory, setAggHistory] = useState<number[]>([]);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now() / 1000);
  const [ending, setEnding] = useState(false);
  const wsRef = useRef<WSClient | null>(null);

  useEffect(() => {
    if (!creds) {
      nav("/");
      return;
    }
  }, [creds, nav]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() / 1000), 500);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!creds) return;
    const ws = new WSClient(
      `/ws/host/${room}?token=${encodeURIComponent(creds.host_token)}`
    );
    wsRef.current = ws;
    ws.on((msg) => {
      if (msg.type === "snapshot") {
        setStartedAt(msg.started_at || null);
        const next: Record<string, ParticipantState> = {};
        for (const p of msg.participants || []) {
          next[p.id] = {
            id: p.id,
            name: p.name,
            score: p.score || 0,
            state: p.state || "away",
            connected: !!p.connected,
            history: (p.samples || []).map((s: any) => s.score),
          };
        }
        setParticipants(next);
        setAggregate(msg.aggregate || { avg: 0, connected: 0, total: 0 });
      } else if (msg.type === "participant_joined") {
        setParticipants((prev) => ({
          ...prev,
          [msg.participant.id]: prev[msg.participant.id] || {
            id: msg.participant.id,
            name: msg.participant.name,
            score: 0,
            state: "away",
            connected: true,
            history: [],
          },
        }));
        setAggregate(msg.aggregate);
      } else if (msg.type === "participant_left") {
        setParticipants((prev) =>
          prev[msg.participant_id]
            ? {
                ...prev,
                [msg.participant_id]: {
                  ...prev[msg.participant_id],
                  connected: false,
                },
              }
            : prev
        );
        setAggregate(msg.aggregate);
      } else if (msg.type === "sample") {
        setParticipants((prev) => {
          const cur = prev[msg.participant_id] || {
            id: msg.participant_id,
            name: msg.name,
            score: 0,
            state: "away",
            connected: true,
            history: [],
          };
          const history = [...cur.history, msg.score].slice(-60);
          return {
            ...prev,
            [msg.participant_id]: {
              ...cur,
              score: msg.score,
              state: msg.state,
              connected: true,
              history,
            },
          };
        });
        setAggregate(msg.aggregate);
        setAggHistory((h) => [...h, msg.aggregate.avg].slice(-120));
      } else if (msg.type === "started") {
        setStartedAt(msg.started_at);
      } else if (msg.type === "ended") {
        nav(`/host/${room}/report`);
      }
    });
    ws.connect();
    return () => ws.close();
  }, [room, creds, nav]);

  async function endMeeting() {
    if (!creds) return;
    if (!confirm("End the session for everyone?")) return;
    setEnding(true);
    try {
      await api.endSession(room, creds.host_token);
      nav(`/host/${room}/report`);
    } catch (e: any) {
      toast.error("Could not end session", { description: String(e) });
      setEnding(false);
    }
  }

  const sortedParticipants = useMemo(
    () =>
      Object.values(participants).sort(
        (a, b) => Number(b.connected) - Number(a.connected) || b.score - a.score
      ),
    [participants]
  );

  const elapsed = startedAt ? Math.max(0, now - startedAt) : 0;

  if (!creds) return null;

  return (
    <motion.main
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="min-h-screen px-6 py-6"
    >
      <header className="max-w-7xl mx-auto flex items-center justify-between">
        <Logo />
        <div className="flex items-center gap-2">
          <div className="chip border-white/10 bg-white/5">
            <Clock className="h-3.5 w-3.5 text-cyan" />
            <span className="num">{fmtDuration(elapsed)}</span>
          </div>
          <div className="chip border-white/10 bg-white/5">
            <Users className="h-3.5 w-3.5 text-violet-300" />
            {aggregate.connected}/{aggregate.total}
          </div>
          <button
            onClick={endMeeting}
            disabled={ending}
            className="btn-danger"
          >
            <Square className="h-4 w-4" />
            {ending ? "Ending…" : "End meeting"}
          </button>
        </div>
      </header>

      <section className="max-w-7xl mx-auto pt-8 grid lg:grid-cols-[320px_1fr] gap-6">
        <div className="space-y-4">
          <div className="card p-6 flex flex-col items-center">
            <div className="text-xs uppercase tracking-widest text-muted">
              Aggregate engagement
            </div>
            <div className="mt-4">
              <Gauge value={aggregate.avg} label="avg attention" />
            </div>
            <div className="mt-4 w-full">
              <Sparkline data={aggHistory} width={260} height={56} />
            </div>
          </div>
          <div className="card p-6">
            <div className="text-xs uppercase tracking-widest text-muted mb-3">
              Status
            </div>
            <div className="flex items-center gap-2 text-sm">
              <Activity className="h-4 w-4 text-success" />
              {startedAt ? "Live · streaming" : "Waiting for start"}
            </div>
            <div className="mt-2 flex items-center gap-2 text-sm text-muted">
              Room <span className="num">{room}</span>
            </div>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-3">
            <div className="font-display text-lg font-semibold">
              Participants
            </div>
            <div className="text-xs text-muted">
              Sorted by score. Updates ~5×/sec.
            </div>
          </div>
          <motion.div
            layout
            className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4"
          >
            <AnimatePresence>
              {sortedParticipants.length === 0 ? (
                <div className="card p-8 col-span-full text-center text-muted">
                  No participants yet. Share the room code to get started.
                </div>
              ) : (
                sortedParticipants.map((p) => (
                  <ParticipantCard key={p.id} p={p} />
                ))
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      </section>
    </motion.main>
  );
}

function ParticipantCard({ p }: { p: ParticipantState }) {
  const meta = stateMeta(p.state);
  const ringColor =
    p.score >= 70 ? "#10B981" : p.score >= 45 ? "#F59E0B" : "#F43F5E";
  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ type: "spring", stiffness: 200, damping: 22 }}
      className="card p-5 relative overflow-hidden"
    >
      <motion.div
        aria-hidden
        className="absolute -inset-px rounded-2xl pointer-events-none"
        animate={{
          boxShadow: p.connected
            ? `0 0 0 1px ${ringColor}33, 0 0 40px ${ringColor}22`
            : "0 0 0 1px rgba(255,255,255,0.05)",
        }}
        transition={{ duration: 0.6 }}
      />
      <div className="flex items-center gap-3 relative">
        <div
          className="h-10 w-10 rounded-full bg-grad-primary flex items-center justify-center text-sm font-semibold"
        >
          {p.name.slice(0, 1).toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <div className="truncate font-medium">{p.name}</div>
          <div className={`text-xs flex items-center gap-1.5 ${meta.color}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
            {meta.label}
          </div>
        </div>
        <div className="text-right">
          {p.connected ? (
            <Wifi className="h-3.5 w-3.5 text-success inline-block" />
          ) : (
            <WifiOff className="h-3.5 w-3.5 text-muted inline-block" />
          )}
        </div>
      </div>
      <div className="mt-3 flex items-end gap-2 relative">
        <div
          className="num text-4xl font-semibold"
          style={{ color: ringColor }}
        >
          {Math.round(p.score)}
        </div>
        <div className="text-muted text-xs pb-2">/100</div>
        <div className="ml-auto">
          <Sparkline data={p.history} width={120} height={36} />
        </div>
      </div>
    </motion.div>
  );
}
