import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import {
  Copy,
  Users,
  Play,
  ArrowLeft,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { Logo } from "../components/Logo";
import { api } from "../lib/api";
import { hostStore } from "../lib/storage";

export function HostLobby() {
  const { room = "" } = useParams();
  const nav = useNavigate();
  const creds = hostStore.get(room);
  const [count, setCount] = useState(0);
  const [copied, setCopied] = useState(false);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    if (!creds) {
      toast.error("You are not the host of this session");
      nav("/");
      return;
    }
  }, [creds, nav]);

  // Poll session for participant count until started
  useEffect(() => {
    if (!creds) return;
    let stop = false;
    const tick = async () => {
      try {
        const s = await api.getSession(room);
        if (stop) return;
        setCount(s.participant_count);
        if (s.started) nav(`/host/${room}/live`, { replace: true });
      } catch {
        // ignore
      }
    };
    tick();
    const id = setInterval(tick, 1500);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [room, creds, nav]);

  if (!creds) return null;

  const joinUrl = `${window.location.origin}/join/${room}`;

  async function copyCode() {
    await navigator.clipboard.writeText(room);
    setCopied(true);
    toast.success("Room code copied");
    setTimeout(() => setCopied(false), 1500);
  }

  async function copyLink() {
    await navigator.clipboard.writeText(joinUrl);
    toast.success("Invite link copied");
  }

  async function start() {
    if (!creds) return;
    setStarting(true);
    try {
      await api.startSession(room, creds.host_token);
      nav(`/host/${room}/live`);
    } catch (e: any) {
      toast.error("Could not start", { description: String(e) });
    } finally {
      setStarting(false);
    }
  }

  return (
    <motion.main
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="min-h-screen px-6 py-6"
    >
      <header className="max-w-6xl mx-auto flex items-center justify-between">
        <Logo />
        <Link to="/" className="btn-ghost">
          <ArrowLeft className="h-4 w-4" /> Home
        </Link>
      </header>

      <section className="max-w-6xl mx-auto pt-12 grid lg:grid-cols-2 gap-8">
        <div className="card p-8">
          <div className="text-sm text-muted">Session</div>
          <div className="font-display text-2xl font-semibold mt-1">
            {creds.title || "Untitled session"}
          </div>
          <div className="text-sm text-muted mt-1">
            Hosted by {creds.host_name}
          </div>

          <div className="mt-8">
            <div className="text-xs uppercase tracking-widest text-muted">
              Room code
            </div>
            <div className="mt-2 flex items-center gap-3">
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="num text-6xl md:text-7xl font-semibold tracking-[0.18em] gradient-text"
              >
                {room}
              </motion.div>
              <button onClick={copyCode} className="btn-ghost">
                {copied ? (
                  <CheckCircle2 className="h-4 w-4 text-success" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          </div>

          <div className="mt-6 flex items-center gap-2">
            <input
              readOnly
              value={joinUrl}
              className="input flex-1 text-sm"
            />
            <button onClick={copyLink} className="btn-ghost">
              <Copy className="h-4 w-4" /> Link
            </button>
          </div>

          <div className="mt-8 flex items-center justify-between">
            <motion.div
              key={count}
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              className="chip border-white/10 bg-white/5 text-fg/90"
            >
              <Users className="h-3.5 w-3.5 text-cyan" />
              {count} participant{count === 1 ? "" : "s"} joined
            </motion.div>
            <button
              onClick={start}
              disabled={starting}
              className="btn-primary"
            >
              <Play className="h-4 w-4" />
              {starting ? "Starting…" : "Start session"}
            </button>
          </div>
        </div>

        <div className="card p-8 flex flex-col items-center justify-center">
          <div className="text-sm text-muted mb-4">Scan to join</div>
          <div className="bg-white p-4 rounded-2xl">
            <QRCodeSVG value={joinUrl} size={220} includeMargin={false} />
          </div>
          <div className="text-xs text-muted mt-4 text-center max-w-xs">
            Participants open the link, allow camera, and their attention
            score begins streaming when you start the session.
          </div>
        </div>
      </section>
    </motion.main>
  );
}
