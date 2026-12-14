import { BadgeCheck, CircleDashed, Megaphone } from "lucide-react";
import { EVIDENCE } from "@/lib/kegiatan";
import type { EvidenceLevel } from "@/lib/types";
import { cn } from "@/lib/utils";

export function EvidenceBadge({ level, className }: { level: EvidenceLevel; className?: string }) {
  const e = EVIDENCE[level];
  const Icon = e.tone === "ok" ? BadgeCheck : e.tone === "info" ? Megaphone : CircleDashed;
  return (
    <span title={e.hint} className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
      e.tone === "ok" ? "bg-success/15 text-success" : e.tone === "info" ? "bg-accent-soft text-accent" : "bg-surface-3 text-muted", className)}>
      <Icon size={13} aria-hidden /> {e.label}
    </span>
  );
}
