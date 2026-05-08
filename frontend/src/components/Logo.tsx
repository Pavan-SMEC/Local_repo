import { Eye } from "lucide-react";
import { Link } from "react-router-dom";

export function Logo({ to = "/" }: { to?: string }) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-2 group select-none"
    >
      <span className="relative inline-flex items-center justify-center h-9 w-9 rounded-xl bg-grad-primary shadow-glow">
        <Eye className="h-5 w-5 text-white" />
        <span className="absolute inset-0 rounded-xl ring-1 ring-white/20" />
      </span>
      <span className="font-display text-xl font-semibold tracking-tight">
        <span className="gradient-text">Focal</span>
      </span>
    </Link>
  );
}
