import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Eye,
  Activity,
  ShieldCheck,
  BarChart3,
  ArrowRight,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Logo } from "../components/Logo";
import { api } from "../lib/api";
import { hostStore } from "../lib/storage";

export function Home() {
  const nav = useNavigate();
  const [hostName, setHostName] = useState("");
  const [title, setTitle] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [creating, setCreating] = useState(false);

  async function handleHost() {
    if (creating) return;
    setCreating(true);
    try {
      const name = hostName.trim() || "Host";
      const res = await api.createSession(name, title.trim() || undefined);
      hostStore.save({
        room: res.room_code,
        host_token: res.host_token,
        host_id: res.host_id,
        host_name: name,
        title: title.trim() || null,
      });
      nav(`/host/${res.room_code}`);
    } catch (e: any) {
      toast.error("Could not create session", { description: String(e) });
    } finally {
      setCreating(false);
    }
  }

  function handleJoin() {
    const code = joinCode.trim().toUpperCase();
    if (code.length < 4) {
      toast.error("Enter a valid room code");
      return;
    }
    nav(`/join/${code}`);
  }

  return (
    <motion.main
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="min-h-screen px-6 py-6"
    >
      <header className="max-w-7xl mx-auto flex items-center justify-between">
        <Logo />
        <div className="flex items-center gap-2 text-sm text-muted">
          <ShieldCheck className="h-4 w-4 text-success" />
          On-device AI · Privacy-first
        </div>
      </header>

      <section className="max-w-7xl mx-auto pt-16 pb-12 grid lg:grid-cols-2 gap-12 items-center">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <div className="chip border-violet/40 bg-violet/10 text-violet-200 mb-6">
            <Activity className="h-3.5 w-3.5" /> New · Live engagement insights
          </div>
          <h1 className="font-display text-5xl md:text-6xl font-semibold tracking-tight leading-[1.05]">
            See who's <span className="gradient-text">really</span>
            <br /> paying attention.
          </h1>
          <p className="mt-5 text-lg text-muted max-w-xl">
            Focal runs alongside your Zoom, Meet, or Teams call. Each
            participant's browser computes an attention score on-device — only
            the host sees the analytics, in real time and after the meeting.
          </p>

          <div className="mt-8 grid sm:grid-cols-2 gap-4">
            <div className="card p-5">
              <div className="text-sm text-muted mb-3">Host a meeting</div>
              <input
                className="input mb-3"
                placeholder="Your name"
                value={hostName}
                onChange={(e) => setHostName(e.target.value)}
              />
              <input
                className="input mb-3"
                placeholder="Session title (optional)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <button
                onClick={handleHost}
                disabled={creating}
                className="btn-primary w-full"
              >
                {creating ? "Creating…" : "Start hosting"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
            <div className="card p-5">
              <div className="text-sm text-muted mb-3">Join with code</div>
              <input
                className="input mb-3 uppercase tracking-[0.2em] text-center num"
                placeholder="ABC123"
                maxLength={8}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                onKeyDown={(e) => e.key === "Enter" && handleJoin()}
              />
              <button onClick={handleJoin} className="btn-ghost w-full">
                <Users className="h-4 w-4" /> Join meeting
              </button>
              <p className="text-xs text-muted mt-3">
                Your video stays on your device. Only an attention score is
                shared with the host.
              </p>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2, duration: 0.6 }}
          className="relative"
        >
          <FloatingPreview />
        </motion.div>
      </section>

      <section className="max-w-7xl mx-auto py-16 grid md:grid-cols-3 gap-5">
        <FeatureCard
          icon={<Activity className="h-5 w-5" />}
          title="Live engagement"
          desc="Watch attention shift in real time across every participant in your room."
        />
        <FeatureCard
          icon={<ShieldCheck className="h-5 w-5" />}
          title="Privacy by default"
          desc="Faces are analyzed in the browser. No video ever leaves the device — only a numeric score."
        />
        <FeatureCard
          icon={<BarChart3 className="h-5 w-5" />}
          title="Actionable reports"
          desc="A beautifully visualized post-meeting report — only for the host. Export CSV or save as PDF."
        />
      </section>

      <footer className="max-w-7xl mx-auto py-10 text-center text-sm text-muted">
        Built with FastAPI, React, and MediaPipe FaceLandmarker.
      </footer>
    </motion.main>
  );
}

function FeatureCard({
  icon,
  title,
  desc,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
}) {
  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ type: "spring", stiffness: 200, damping: 18 }}
      className="card p-6"
    >
      <div className="h-10 w-10 rounded-xl bg-grad-soft flex items-center justify-center text-violet-200 mb-4">
        {icon}
      </div>
      <div className="font-display text-lg font-semibold">{title}</div>
      <div className="text-sm text-muted mt-1.5">{desc}</div>
    </motion.div>
  );
}

function FloatingPreview() {
  return (
    <div className="relative aspect-square max-w-md mx-auto">
      <motion.div
        animate={{ y: [0, -10, 0] }}
        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
        className="absolute inset-0 rounded-3xl card p-6"
      >
        <div className="flex items-center gap-2 text-xs text-muted">
          <span className="h-2 w-2 rounded-full bg-success" />
          Live · 4 participants
        </div>
        <div className="mt-4 flex items-end gap-2">
          <div className="num text-6xl font-semibold gradient-text">82</div>
          <div className="text-muted text-sm pb-2">% engaged</div>
        </div>
        <svg viewBox="0 0 300 100" className="mt-4 w-full">
          <defs>
            <linearGradient id="hp-l" x1="0" x2="1">
              <stop offset="0" stopColor="#7C3AED" />
              <stop offset="1" stopColor="#06B6D4" />
            </linearGradient>
            <linearGradient id="hp-f" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="rgba(124,58,237,0.35)" />
              <stop offset="1" stopColor="rgba(6,182,212,0)" />
            </linearGradient>
          </defs>
          <path
            d="M0,70 C30,60 50,40 80,45 C110,50 140,20 170,25 C200,30 230,55 260,40 C280,30 295,35 300,30"
            fill="none"
            stroke="url(#hp-l)"
            strokeWidth="3"
          />
          <path
            d="M0,70 C30,60 50,40 80,45 C110,50 140,20 170,25 C200,30 230,55 260,40 C280,30 295,35 300,30 L300,100 L0,100 Z"
            fill="url(#hp-f)"
          />
        </svg>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {[
            { n: "Aanya", v: 92 },
            { n: "Karthik", v: 78 },
            { n: "Liang", v: 64 },
            { n: "Maya", v: 51 },
          ].map((p) => (
            <div
              key={p.n}
              className="flex items-center gap-3 p-2.5 rounded-xl bg-white/5 border border-white/10"
            >
              <div className="h-8 w-8 rounded-full bg-grad-primary flex items-center justify-center text-xs font-semibold">
                {p.n[0]}
              </div>
              <div className="flex-1">
                <div className="text-sm">{p.n}</div>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-grad-primary"
                    style={{ width: `${p.v}%` }}
                  />
                </div>
              </div>
              <div className="num text-sm">{p.v}</div>
            </div>
          ))}
        </div>
      </motion.div>
      <motion.div
        animate={{ y: [0, 8, 0] }}
        transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
        className="absolute -bottom-6 -left-6 card p-4 w-48"
      >
        <div className="text-xs text-muted mb-1">Eye contact</div>
        <div className="num text-2xl font-semibold">94%</div>
        <div className="mt-2 flex items-center gap-1.5 text-xs text-success">
          <Eye className="h-3.5 w-3.5" /> Looking at screen
        </div>
      </motion.div>
    </div>
  );
}
