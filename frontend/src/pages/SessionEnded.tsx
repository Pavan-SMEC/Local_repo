import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Sparkles, Heart } from "lucide-react";
import { Logo } from "../components/Logo";

export function SessionEnded() {
  return (
    <motion.main
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="min-h-screen px-6 py-6"
    >
      <header className="max-w-5xl mx-auto flex items-center justify-between">
        <Logo />
      </header>

      <section className="max-w-xl mx-auto pt-24">
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 120, damping: 14 }}
          className="card p-10 text-center"
        >
          <div className="mx-auto h-14 w-14 rounded-2xl bg-grad-primary flex items-center justify-center shadow-glow">
            <Sparkles className="h-7 w-7 text-white" />
          </div>
          <h1 className="font-display text-3xl font-semibold mt-6">
            Thanks for joining!
          </h1>
          <p className="text-muted mt-3">
            The session has ended. Only the host receives the engagement
            report — your data stays with them.
          </p>
          <div className="mt-8 flex items-center justify-center gap-2 text-sm text-muted">
            <Heart className="h-4 w-4 text-danger" /> See you next time
          </div>
          <Link to="/" className="btn-ghost mt-8 inline-flex">
            Back to home
          </Link>
        </motion.div>
      </section>
    </motion.main>
  );
}
