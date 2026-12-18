"use client";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

export function StarsView({ value, size = 14, className }: { value: number; size?: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} aria-label={`${value} dari 5 bintang`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={size} className={i <= Math.round(value) ? "fill-amber-400 text-amber-400" : "text-line"} aria-hidden />
      ))}
    </span>
  );
}

export function StarsInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div role="radiogroup" aria-label="Beri bintang" className="inline-flex gap-1">
      {[1, 2, 3, 4, 5].map((i) => (
        <button key={i} type="button" role="radio" aria-checked={value === i} aria-label={`${i} bintang`}
          onClick={() => onChange(i)} className="rounded p-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
          <Star size={26} className={i <= value ? "fill-amber-400 text-amber-400" : "text-muted"} />
        </button>
      ))}
    </div>
  );
}
