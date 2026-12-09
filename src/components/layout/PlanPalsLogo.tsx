"use client";

import Image from "next/image";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

const APP_ICON = "/brand/favicon-48.png";

type PlanPalsLogoProps = {
  /** Full wordmark when expanded; icon-only when sidebar is collapsed */
  collapsed?: boolean;
};

export function PlanPalsLogo({ collapsed = false }: PlanPalsLogoProps) {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const isDark = !mounted || resolvedTheme !== "light";

  const appIcon = (
    <Image
      src={APP_ICON}
      alt="PlanPals"
      width={48}
      height={48}
      className="h-11 w-11 shrink-0 rounded-xl object-cover shadow-sm ring-1 ring-border/60"
      priority
    />
  );

  if (collapsed) {
    return appIcon;
  }

  return (
    <div className="flex min-w-0 items-center gap-2.5 group-data-[collapsible=icon]:hidden">
      {appIcon}
      <div className="min-w-0">
        <Image
          src={isDark ? "/brand/logo-dark.png" : "/brand/logo-light.png"}
          alt="PlanPals"
          width={200}
          height={48}
          className="h-8 w-auto max-w-[150px] object-contain object-left"
          priority
        />
        <p className="mt-0.5 truncate text-[10px] text-muted-foreground">Plan Smart. Manage Together.</p>
      </div>
    </div>
  );
}