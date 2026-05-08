import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Camera,
  ShieldCheck,
  Loader2,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { Logo } from "../components/Logo";
import { api } from "../lib/api";
import { partStore } from "../lib/storage";
import { useCamera } from "../lib/useCamera";
import {
  AttentionTracker,
  getFaceLandmarker,
} from "../lib/attention";
import { WSClient } from "../lib/ws";

type Phase = "form" | "waiting" | "live";

export function Join() {
  const { room = "" } = useParams();
  const nav = useNavigate();
  const existing = partStore.get(room);
  const [name, setName] = useState(existing?.name || "");
  const [joining, setJoining] = useState(false);
  const [phase, setPhase] = useState<Phase>(existing ? "waiting" : "form");
  const [creds, setCreds] = useState(existing);
  const [sessionTitle, setSessionTitle] = useState<string | null>(null);
  const [started, setStarted] = useState(false);

  const { videoRef, ready: camReady, error: camError } = useCamera(
    phase !== "form"
  );
  const [modelReady, setModelReady] = useState(false);
  const [tracking, setTracking] = useState(false);
  const [score, setScore] = useState(0);
  const [stateLabel, setStateLabel] = useState<"engaged" | "distracted" | "away">("away");
  const [hasFace, setHasFace] = useState(false);

  const wsRef = useRef<WSClient | null>(null);
  const trackerRef = useRef<AttentionTracker | null>(null);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const lastSentRef = useRef<number>(0);

  // Pre-fetch session info for nicer UI
  useEffect(() => {
    api
      .getSession(room)
      .then((s) => {
        setSessionTitle(s.title);
        setStarted(s.started);
        if (s.ended) {
          nav(`/ended/${room}`, { replace: true });
        }
      })
      .catch(() => {
        toast.error("Session not found");
        nav("/");
      });
  }, [room, nav]);

  async function doJoin() {
    if (!name.trim()) {
      toast.error("Please enter your name");
      return;
    }
    setJoining(true);
    try {
      const res = await api.joinSession(room, name.trim());
      const c = {
        room: res.room_code,
        participant_id: res.participant_id,
        participant_token: res.participant_token,
        name: name.trim(),
      };
      partStore.save(c);
      setCreds(c);
      setStarted(res.started);
      setPhase("waiting");
    } catch (e: any) {
      toast.error("Could not join", { description: String(e) });
    } finally {
      setJoining(false);
    }
  }

  // WebSocket connection
  useEffect(() => {
    if (!creds) return;
    const ws = new WSClient(
      `/ws/participant/${creds.room}/${creds.participant_id}?token=${encodeURIComponent(
        creds.participant_token
      )}`
    );
    wsRef.current = ws;
    ws.on((msg) => {
      if (msg.type === "started") {
        setStarted(true);
        setPhase("live");
        startTimeRef.current = performance.now();
      } else if (msg.type === "ended") {
        nav(`/ended/${creds.room}`);
      } else if (msg.type === "hello") {
        if (msg.started) {
          setStarted(true);
          setPhase("live");
          startTimeRef.current = performance.now();
        }
      } else if (msg.type === "error") {
        toast.error(msg.message || "Connection error");
      }
    });
    ws.connect();
    return () => ws.close();
  }, [creds, nav]);

  // Load face landmarker model
  useEffect(() => {
    if (phase === "form") return;
    let cancelled = false;
    getFaceLandmarker()
      .then(() => {
        if (!cancelled) setModelReady(true);
      })
      .catch((e) => {
        toast.error("Failed to load face model", { description: String(e) });
      });
    return () => {
      cancelled = true;
    };
  }, [phase]);

  // Tracking loop
  useEffect(() => {
    if (phase !== "live" || !camReady || !modelReady) return;
    let stopped = false;
    trackerRef.current = new AttentionTracker();
    setTracking(true);

    let lastTs = 0;
    const TARGET_INTERVAL_MS = 200; // ~5 Hz
    const SEND_INTERVAL_MS = 2000;

    async function loop() {
      if (stopped) return;
      const now = performance.now();
      if (now - lastTs >= TARGET_INTERVAL_MS) {
        lastTs = now;
        try {
          const lm = await getFaceLandmarker();
          const video = videoRef.current;
          if (video && video.readyState >= 2) {
            const result = lm.detectForVideo(video, now);
            const out = trackerRef.current!.process(result as any);
            setScore(out.score);
            setStateLabel(out.state);
            setHasFace(out.hasFace);
            // Send to backend at lower cadence
            if (
              wsRef.current &&
              startTimeRef.current !== null &&
              now - lastSentRef.current >= SEND_INTERVAL_MS
            ) {
              lastSentRef.current = now;
              const t = (now - startTimeRef.current) / 1000;
              wsRef.current.send({
                type: "sample",
                t,
                score: out.score,
                state: out.state,
              });
            }
          }
        } catch {
          // ignore frame errors
        }
      }
      rafRef.current = requestAnimationFrame(loop);
    }
    loop();
    return () => {
      stopped = true;
      setTracking(false);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [phase, camReady, modelReady, videoRef]);

  return (
    <motion.main
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="min-h-screen px-6 py-6"
    >
      <header className="max-w-5xl mx-auto flex items-center justify-between">
        <Logo />
        <div className="chip border-white/10 bg-white/5 text-muted">
          <ShieldCheck className="h-3.5 w-3.5 text-success" />
          On-device · No video uploaded
        </div>
      </header>

      <section className="max-w-5xl mx-auto pt-12">
        {phase === "form" ? (
          <div className="card p-8 max-w-md mx-auto">
            <div className="text-sm text-muted">Joining session</div>
            <div className="font-display text-2xl font-semibold mt-1">
              {sessionTitle || `Room ${room}`}
            </div>
            <div className="text-xs text-muted mt-1 num tracking-widest">
              {room}
            </div>
            <div className="mt-6">
              <label className="text-xs text-muted">Your name</label>
              <input
                autoFocus
                className="input mt-2"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && doJoin()}
                placeholder="e.g. Aanya"
              />
            </div>
            <button
              onClick={doJoin}
              disabled={joining}
              className="btn-primary w-full mt-6"
            >
              {joining ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Camera className="h-4 w-4" />
              )}
              {joining ? "Joining…" : "Join with camera"}
            </button>
            <div className="mt-4 text-xs text-muted">
              We'll ask for camera permission. Your video is processed locally
              and never uploaded.
            </div>
          </div>
        ) : (
          <div className="grid lg:grid-cols-[1fr_320px] gap-8 items-start">
            <div className="card p-6">
              <CameraPreview
                videoRef={videoRef}
                ready={camReady}
                error={camError}
                hasFace={hasFace}
                state={stateLabel}
              />
            </div>
            <div className="space-y-4">
              <div className="card p-6">
                <div className="text-xs uppercase tracking-widest text-muted">
                  Status
                </div>
                <div className="mt-3">
                  {started && tracking ? (
                    <div className="flex items-center gap-2 text-success">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>You're connected · Camera on</span>
                    </div>
                  ) : !modelReady ? (
                    <div className="flex items-center gap-2 text-muted">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Loading attention model…
                    </div>
                  ) : !camReady ? (
                    <div className="flex items-center gap-2 text-warning">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Waiting for camera…
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-muted">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Waiting for host to start…
                    </div>
                  )}
                </div>
                {camError ? (
                  <div className="mt-3 chip border-danger/40 bg-danger/10 text-danger">
                    <AlertTriangle className="h-3.5 w-3.5" /> {camError}
                  </div>
                ) : null}
              </div>
              <div className="card p-6">
                <div className="text-xs uppercase tracking-widest text-muted">
                  Privacy
                </div>
                <p className="mt-3 text-sm text-fg/80">
                  Your video stays on this device. Only an attention score is
                  shared with the host. The host sees no individual analytics
                  during the session for participants by name beyond their
                  current score, and no recording is made.
                </p>
              </div>
            </div>
          </div>
        )}
      </section>
    </motion.main>
  );
}

function CameraPreview({
  videoRef,
  ready,
  error,
  hasFace,
  state,
}: {
  videoRef: React.RefObject<HTMLVideoElement>;
  ready: boolean;
  error: string | null;
  hasFace: boolean;
  state: "engaged" | "distracted" | "away";
}) {
  const ringColor =
    state === "engaged"
      ? "rgba(16,185,129,0.55)"
      : state === "distracted"
      ? "rgba(245,158,11,0.55)"
      : "rgba(244,63,94,0.55)";
  return (
    <div className="relative mx-auto" style={{ maxWidth: 720 }}>
      <motion.div
        animate={{
          boxShadow: hasFace
            ? `0 0 0 2px ${ringColor}, 0 0 60px ${ringColor}`
            : "0 0 0 1px rgba(255,255,255,0.08)",
        }}
        transition={{ duration: 0.6 }}
        className="aspect-video rounded-2xl overflow-hidden bg-black/60"
      >
        <video
          ref={videoRef}
          playsInline
          muted
          className="w-full h-full object-cover [transform:scaleX(-1)]"
        />
      </motion.div>
      {!ready && !error ? (
        <div className="absolute inset-0 flex items-center justify-center text-muted">
          <Loader2 className="h-5 w-5 animate-spin mr-2" /> Initializing camera…
        </div>
      ) : null}
      {error ? (
        <div className="absolute inset-0 flex items-center justify-center text-danger">
          <AlertTriangle className="h-5 w-5 mr-2" /> {error}
        </div>
      ) : null}
    </div>
  );
}
