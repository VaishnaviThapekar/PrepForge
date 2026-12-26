"use client";

import { cn } from "@/lib/utils";

export type InterviewerStatus =
  | "listening"
  | "thinking"
  | "speaking"
  | "completed";

interface InterviewerAvatarProps {
  status: InterviewerStatus;
  difficulty: number;
  currentTurn: number;
  maxTurns: number;
  targetTrack: string;
}

const STATUS_META: Record<
  InterviewerStatus,
  { label: string; dot: string; text: string }
> = {
  listening: {
    label: "Listening",
    dot: "bg-emerald-500",
    text: "text-emerald-600 dark:text-emerald-400",
  },
  thinking: {
    label: "Evaluating",
    dot: "bg-amber-500 animate-pulse",
    text: "text-amber-600 dark:text-amber-400",
  },
  speaking: {
    label: "Streaming",
    dot: "bg-primary animate-ping",
    text: "text-primary",
  },
  completed: {
    label: "Completed",
    dot: "bg-muted-foreground",
    text: "text-muted-foreground",
  },
};

const DIFF_LABELS: Record<number, string> = {
  1: "L1 · Foundational",
  2: "L2 · Easy-Mid",
  3: "L3 · Intermediate",
  4: "L4 · Hard",
  5: "L5 · Staff",
};

export function InterviewerAvatar({
  status,
  difficulty,
  currentTurn,
  maxTurns,
  targetTrack,
}: InterviewerAvatarProps) {
  const meta = STATUS_META[status];
  const diff = Math.max(1, Math.min(5, difficulty));

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-2.5">
      <div className="flex items-center gap-3 min-w-0">
        {/* Minimalist pulse indicator */}
        <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-background">
          <span className={cn("h-2 w-2 rounded-full", meta.dot)} />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-semibold tracking-tight">
              Principal Interviewer
            </span>
            <span className={cn("text-[11px] font-medium", meta.text)}>
              · {meta.label}
            </span>
          </div>
          <p className="truncate text-[11px] text-muted-foreground">
            {targetTrack}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        {/* Dot-matrix difficulty gauge */}
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-medium text-muted-foreground">
            {DIFF_LABELS[diff]}
          </span>
          <div
            className="flex items-center gap-1"
            aria-label={`Difficulty level ${diff} of 5`}
          >
            {[1, 2, 3, 4, 5].map((lvl) => (
              <span
                key={lvl}
                className={cn(
                  "h-2 w-2 rounded-[2px] transition-colors",
                  lvl <= diff
                    ? diff >= 4
                      ? "bg-rose-500"
                      : diff === 3
                      ? "bg-primary"
                      : "bg-emerald-500"
                    : "bg-border"
                )}
              />
            ))}
          </div>
        </div>

        <span className="hidden h-4 w-px bg-border sm:block" />

        {/* Segmented turn bar */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
            {Array.from({ length: maxTurns }).map((_, i) => (
              <span
                key={i}
                className={cn(
                  "h-1.5 w-4 rounded-full transition-colors",
                  i < currentTurn ? "bg-foreground" : "bg-border"
                )}
              />
            ))}
          </div>
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {Math.min(currentTurn, maxTurns)}/{maxTurns}
          </span>
        </div>
      </div>
    </div>
  );
}
