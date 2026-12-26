"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import type { BulletRewrite } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface BulletComparisonCardProps {
  index: number;
  bullet: BulletRewrite;
  accepted: boolean;
  onToggleAccept: (index: number) => void;
}

export function BulletComparisonCard({
  index,
  bullet,
  accepted,
  onToggleAccept,
}: BulletComparisonCardProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(bullet.improved);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className={cn(
        "overflow-hidden rounded-lg border transition-colors",
        accepted ? "border-emerald-500/40" : "border-border hover:border-foreground/20"
      )}
    >
      {/* Hairline Diff Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-3.5 py-2">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-mono text-[11px] text-muted-foreground">
            #{String(index + 1).padStart(2, "0")}
          </span>
          <span className="h-3 w-px bg-border" />
          <span
            className={cn(
              "inline-flex items-center gap-1.5 text-[11px] font-medium",
              accepted
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-muted-foreground"
            )}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                accepted ? "bg-emerald-500" : "bg-muted-foreground/50"
              )}
            />
            {accepted ? "Accepted" : "Suggested rewrite"}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleCopy}
            className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-emerald-500" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                Copy
              </>
            )}
          </Button>
          <Button
            variant={accepted ? "secondary" : "default"}
            size="sm"
            onClick={() => onToggleAccept(index)}
            className={cn(
              "h-7 px-2.5 text-xs",
              accepted &&
                "border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
            )}
          >
            <Check className="h-3 w-3" />
            {accepted ? "Accepted" : "Accept"}
          </Button>
        </div>
      </div>

      {/* GitHub / Linear Diff Rows */}
      <div className="divide-y divide-border/70 text-[13px] leading-relaxed">
        <div className="flex gap-3 bg-rose-500/[0.035] px-3.5 py-2.5">
          <span className="select-none font-mono text-xs font-semibold text-rose-500/80">
            −
          </span>
          <p className="text-muted-foreground line-through decoration-rose-500/30">
            {bullet.original}
          </p>
        </div>
        <div className="flex gap-3 bg-emerald-500/[0.04] px-3.5 py-2.5">
          <span className="select-none font-mono text-xs font-semibold text-emerald-500">
            +
          </span>
          <p className="font-medium text-foreground">{bullet.improved}</p>
        </div>
      </div>

      {/* Rationale Footer */}
      <div className="border-t border-border/70 bg-card px-3.5 py-2 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">Rationale: </span>
        {bullet.reason}
      </div>
    </div>
  );
}
