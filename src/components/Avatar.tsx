"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { avatarHue, cn, initials, resolveAvatar } from "@/lib/utils";

export function Avatar({
  name,
  avatar,
  mode,
  seed,
  size = 36,
  className,
}: {
  name: string | null | undefined;
  avatar?: string | null;
  mode?: string | null;
  seed?: string;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const url = resolveAvatar(avatar, mode);
  const hue = avatarHue(seed ?? name ?? "?");
  if (url && !failed) {
    return (
      <img
        src={url}
        alt=""
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={cn("shrink-0 rounded-full object-cover bg-surface-3", className)}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white", className)}
      style={{ width: size, height: size, fontSize: size * 0.38, background: `hsl(${hue} 45% 38%)` }}
    >
      {initials(name)}
    </span>
  );
}
