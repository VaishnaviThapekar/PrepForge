"use client";

import { useEffect, useMemo, useState } from "react";
import { Award, Flame, TrendingUp } from "lucide-react";
import type { AnalyticsSummary, DailyActivityPoint } from "@/lib/types";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

interface AnalyticsPanelProps {
  analytics: AnalyticsSummary | null;
}

const HEATMAP_LEVEL_CLASSES = [
  "bg-muted/80 border-border/60",
  "bg-primary/25 border-primary/30",
  "bg-primary/50 border-primary/55",
  "bg-primary/75 border-primary/80",
  "bg-primary border-primary",
];

function heatLevel(count: number): number {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count === 2) return 2;
  if (count <= 4) return 3;
  return 4;
}

function formatShortDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function barColor(score: number): string {
  if (score >= 75) return "bg-emerald-500";
  if (score >= 52) return "bg-primary";
  return "bg-amber-500";
}

export function AnalyticsPanel({ analytics }: AnalyticsPanelProps) {
  const [trendFilter, setTrendFilter] = useState<"all" | "interview" | "resume">("all");
  const [hoveredDay, setHoveredDay] = useState<DailyActivityPoint | null>(null);
  const [hoveredPointIdx, setHoveredPointIdx] = useState<number | null>(null);
  const [masteredCards, setMasteredCards] = useState(0);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("prepforge-mastered-cards");
      if (raw) {
        const list = JSON.parse(raw) as unknown;
        if (Array.isArray(list)) setMasteredCards(list.length);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const filteredPoints = useMemo(() => {
    const pts = analytics?.score_trend ?? [];
    if (trendFilter === "all") return pts;
    return pts.filter((p) => p.kind === trendFilter);
  }, [analytics?.score_trend, trendFilter]);

  // Organize 84 daily cells into 12 columns (weeks) × 7 rows
  const heatmapWeeks = useMemo(() => {
    const days = analytics?.daily_activity ?? [];
    const weeks: DailyActivityPoint[][] = [];
    for (let i = 0; i < days.length; i += 7) {
      weeks.push(days.slice(i, i + 7));
    }
    return weeks;
  }, [analytics?.daily_activity]);

  // SVG chart geometry
  const W = 560;
  const H = 176;
  const PAD_X = 28;
  const PAD_TOP = 18;
  const PAD_BOTTOM = 28;
  const plotW = W - PAD_X * 2;
  const plotH = H - PAD_TOP - PAD_BOTTOM;

  const coords = useMemo(() => {
    if (filteredPoints.length === 0) return [];
    return filteredPoints.map((pt, idx) => {
      const x =
        filteredPoints.length === 1
          ? PAD_X + plotW / 2
          : PAD_X + (idx / (filteredPoints.length - 1)) * plotW;
      const clampedScore = Math.max(0, Math.min(100, pt.score));
      const y = PAD_TOP + (1 - clampedScore / 100) * plotH;
      return { x, y, pt };
    });
  }, [filteredPoints, plotW, plotH]);

  const linePath = coords
    .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");
  const areaPath =
    coords.length >= 2
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(PAD_TOP + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(PAD_TOP + plotH).toFixed(1)} Z`
      : "";

  const categoryEntries = Object.entries(analytics?.category_averages ?? {}).sort(
    (a, b) => b[1] - a[1]
  );

  const hoveredPoint =
    hoveredPointIdx !== null ? coords[hoveredPointIdx] ?? null : null;

  if (!analytics) return null;

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Progress Analytics &amp; Streaks
        </h2>
        <div className="flex items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
            <Flame className="h-3.5 w-3.5" />
            {analytics.current_streak_days}d streak
          </span>
          <span className="hidden text-muted-foreground sm:inline">
            Best: {analytics.longest_streak_days}d
          </span>
          <span className="hidden text-muted-foreground sm:inline">
            Cards mastered: {masteredCards}
          </span>
        </div>
      </div>

      {/* Main Charts Row */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Interactive Score Progression Chart */}
        <div className="lg:col-span-7 rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                <TrendingUp className="h-4 w-4 text-primary" />
                Score Progression
              </h3>
              <p className="text-[11px] text-muted-foreground">
                {hoveredPoint
                  ? `${hoveredPoint.pt.label} · ${hoveredPoint.pt.track} · ${hoveredPoint.pt.kind === "interview" ? "Interview" : "Resume"} ${hoveredPoint.pt.score}%`
                  : "Hover any point to inspect session score and track"}
              </p>
            </div>

            <div className="inline-flex rounded-md border border-border bg-muted/50 p-0.5 text-[11px]">
              {(["all", "interview", "resume"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => {
                    setTrendFilter(f);
                    setHoveredPointIdx(null);
                  }}
                  className={cn(
                    "rounded px-2 py-0.5 font-medium capitalize transition-colors",
                    trendFilter === f
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {coords.length === 0 ? (
            <div className="flex h-[176px] flex-col items-center justify-center rounded-lg border border-dashed border-border text-center px-4">
              <p className="text-xs font-medium text-muted-foreground">
                No {trendFilter === "all" ? "" : `${trendFilter} `}scores recorded yet
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground/80">
                Complete a resume analysis or 6-turn mock interview to chart your growth.
              </p>
            </div>
          ) : (
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="h-[176px] w-full overflow-visible"
              role="img"
              aria-label="Score progression line chart"
            >
              <defs>
                <linearGradient id="pf-score-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Horizontal Grid Lines */}
              {[0, 25, 50, 75, 100].map((tick) => {
                const gy = PAD_TOP + (1 - tick / 100) * plotH;
                return (
                  <g key={tick}>
                    <line
                      x1={PAD_X}
                      x2={W - PAD_X}
                      y1={gy}
                      y2={gy}
                      stroke="hsl(var(--border))"
                      strokeDasharray={tick === 0 || tick === 100 ? undefined : "3 4"}
                      strokeWidth="1"
                    />
                    <text
                      x={PAD_X - 6}
                      y={gy + 3}
                      textAnchor="end"
                      className="fill-muted-foreground font-mono text-[9px]"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              {/* Area Fill */}
              {areaPath && <path d={areaPath} fill="url(#pf-score-grad)" />}

              {/* Line */}
              {coords.length >= 2 && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="hsl(var(--primary))"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Hover Crosshair */}
              {hoveredPoint && (
                <line
                  x1={hoveredPoint.x}
                  x2={hoveredPoint.x}
                  y1={PAD_TOP}
                  y2={PAD_TOP + plotH}
                  stroke="hsl(var(--primary))"
                  strokeOpacity="0.4"
                  strokeDasharray="2 3"
                />
              )}

              {/* Data Points */}
              {coords.map((c, idx) => {
                const isHover = hoveredPointIdx === idx;
                const isInterview = c.pt.kind === "interview";
                return (
                  <g
                    key={`${c.pt.date}-${idx}`}
                    onMouseEnter={() => setHoveredPointIdx(idx)}
                    onMouseLeave={() => setHoveredPointIdx(null)}
                    className="cursor-pointer"
                  >
                    <circle cx={c.x} cy={c.y} r="10" fill="transparent" />
                    <circle
                      cx={c.x}
                      cy={c.y}
                      r={isHover ? 5.5 : 3.5}
                      className={cn(
                        "transition-all",
                        isInterview
                          ? "fill-primary stroke-card"
                          : "fill-emerald-500 stroke-card"
                      )}
                      strokeWidth="2"
                    />
                  </g>
                );
              })}

              {/* X-axis edge labels */}
              <text
                x={coords[0].x}
                y={H - 6}
                textAnchor="start"
                className="fill-muted-foreground font-mono text-[9px]"
              >
                {coords[0].pt.label}
              </text>
              {coords.length > 1 && (
                <text
                  x={coords[coords.length - 1].x}
                  y={H - 6}
                  textAnchor="end"
                  className="fill-muted-foreground font-mono text-[9px]"
                >
                  {coords[coords.length - 1].pt.label}
                </text>
              )}
            </svg>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-[11px] text-muted-foreground">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-primary" />
                Interview
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Resume Match
              </span>
            </div>
            <span className="font-mono">
              Best interview:{" "}
              <strong className="text-foreground">
                {typeof analytics.best_interview_score === "number"
                  ? `${Math.round(analytics.best_interview_score)}/100`
                  : "—"}
              </strong>
            </span>
          </div>
        </div>

        {/* 12-Week Streak Heatmap */}
        <div className="lg:col-span-5 rounded-xl border border-border bg-card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                <Flame className="h-4 w-4 text-amber-500" />
                12-Week Activity
              </h3>
              <span className="font-mono text-[11px] text-muted-foreground">
                {analytics.active_days_last_30}/30d active
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground h-4">
              {hoveredDay
                ? `${formatShortDate(hoveredDay.date)} · ${hoveredDay.count} ${hoveredDay.count === 1 ? "activity" : "activities"} (${hoveredDay.analyses} resume, ${hoveredDay.interviews} interview)`
                : "Hover any square to inspect daily practice"}
            </p>
          </div>

          <div className="overflow-x-auto py-1">
            <div className="grid grid-flow-col gap-1.5 w-fit mx-auto">
              {heatmapWeeks.map((week, wIdx) => (
                <div key={wIdx} className="grid grid-rows-7 gap-1.5">
                  {week.map((day) => {
                    const lvl = heatLevel(day.count);
                    return (
                      <div
                        key={day.date}
                        onMouseEnter={() => setHoveredDay(day)}
                        onMouseLeave={() => setHoveredDay(null)}
                        title={`${day.date}: ${day.count}`}
                        className={cn(
                          "h-3.5 w-3.5 rounded-[3px] border transition-transform hover:scale-125 cursor-pointer",
                          HEATMAP_LEVEL_CLASSES[lvl]
                        )}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-border pt-3 text-[11px] text-muted-foreground">
            <div className="flex items-center gap-3">
              <div className="leading-tight">
                <span className="block font-mono text-sm font-semibold text-foreground">
                  {analytics.current_streak_days}d
                </span>
                <span className="text-[10px]">Current</span>
              </div>
              <span className="h-6 w-px bg-border" />
              <div className="leading-tight">
                <span className="block font-mono text-sm font-semibold text-foreground">
                  {analytics.longest_streak_days}d
                </span>
                <span className="text-[10px]">Longest</span>
              </div>
            </div>

            <div className="flex items-center gap-1 text-[10px]">
              <span>Less</span>
              {HEATMAP_LEVEL_CLASSES.map((cls, i) => (
                <span
                  key={i}
                  className={cn("h-2.5 w-2.5 rounded-[2px] border", cls)}
                />
              ))}
              <span>More</span>
            </div>
          </div>
        </div>
      </div>

      {/* Track & Competency Averages Row */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h3 className="text-sm font-semibold">Track Readiness</h3>
          <div className="space-y-3.5">
            {analytics.track_breakdown.map((item) => {
              const displayScore = item.avg_interview_score ?? item.avg_match_score ?? 0;
              const hasData = item.analyses > 0 || item.interviews > 0;
              return (
                <div key={item.track} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium truncate">{item.track}</span>
                    <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">
                      {item.analyses}R · {item.interviews}I ·{" "}
                      <strong className="text-foreground">
                        {hasData ? `${Math.round(displayScore)}%` : "—"}
                      </strong>
                    </span>
                  </div>
                  <Progress
                    value={displayScore}
                    className="h-1.5"
                    indicatorClassName={barColor(displayScore)}
                  />
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              <Award className="h-4 w-4 text-primary" />
              Competency Averages
            </h3>
            <span className="font-mono text-[10px] text-muted-foreground">
              across {analytics.completed_sessions} scorecards
            </span>
          </div>

          {categoryEntries.length === 0 ? (
            <div className="flex h-[108px] items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
              Finish a 6-turn interview to unlock category analytics.
            </div>
          ) : (
            <div className="space-y-3">
              {categoryEntries.slice(0, 5).map(([cat, avg]) => (
                <div key={cat} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="truncate">{cat}</span>
                    <span className="font-mono text-[11px] tabular-nums">{avg}</span>
                  </div>
                  <Progress
                    value={avg}
                    className="h-1.5"
                    indicatorClassName={barColor(avg)}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
