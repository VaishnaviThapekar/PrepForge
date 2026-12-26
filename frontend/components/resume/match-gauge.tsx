"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";

interface MatchGaugeProps {
  score: number;
  cosineSimilarity?: number | null;
  size?: number;
}

export function MatchGauge({
  score,
  cosineSimilarity,
  size = 148,
}: MatchGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(score) ? score : 0));
  const strokeWidth = 9;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  const tone = useMemo(() => {
    if (clamped >= 75) {
      return { label: "Strong Fit", stroke: "text-emerald-500", dot: "bg-emerald-500" };
    }
    if (clamped >= 52) {
      return { label: "Moderate Fit", stroke: "text-primary", dot: "bg-primary" };
    }
    return { label: "Needs Tailoring", stroke: "text-amber-500", dot: "bg-amber-500" };
  }, [clamped]);

  return (
    <div className="flex flex-col items-center justify-center gap-3">
      <div className="relative" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-border"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className={cn("transition-all duration-700 ease-out", tone.stroke)}
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-3xl font-semibold tracking-tight tabular-nums">
            {Math.round(clamped)}
            <span className="text-base font-normal text-muted-foreground">%</span>
          </span>
          <span className="mt-0.5 text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
            Score
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
          <span className={cn("h-1.5 w-1.5 rounded-full", tone.dot)} />
          {tone.label}
        </span>
        {typeof cosineSimilarity === "number" && (
          <span className="rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            cos {cosineSimilarity.toFixed(3)}
          </span>
        )}
      </div>
    </div>
  );
}
