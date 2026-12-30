"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  Brain,
  Building2,
  Cloud,
  Cog,
  Cpu,
  FileText,
  Layers,
  Loader2,
  Palette,
  Play,
  Server,
  Sparkles,
  TrendingUp,
  Upload,
  Zap,
} from "lucide-react";
import {
  analyzeSampleResume,
  checkBackendHealth,
  getAnalyticsSummary,
  listInterviewSessions,
  listResumeAnalyses,
  startInterview,
} from "@/lib/api";
import type {
  AnalyticsSummary,
  BackendHealth,
  InterviewSessionSummary,
  ResumeAnalysisSummary,
  TargetTrack,
  TrackCategory,
} from "@/lib/types";
import { TARGET_TRACKS, TRACK_CATEGORIES } from "@/lib/types";
import { formatRelativeDate } from "@/lib/utils";
import { AnalyticsPanel } from "@/components/dashboard/analytics-panel";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const TRACK_ICON_MAP: Record<TargetTrack, React.ComponentType<{ className?: string }>> = {
  "Off-Campus SDE-1": Layers,
  "BARC/ISRO CS": Cpu,
  "Backend Engineer": Server,
  "Data Science & ML": Brain,
  "Cloud & DevOps": Cloud,
  "Electronics & Embedded (ECE)": Cpu,
  "Mechanical & Aerospace": Cog,
  "Civil & Structural": Building2,
  "Product & Business Analyst": TrendingUp,
  "UI/UX & Product Design": Palette,
};

const PROVIDER_NAMES: Record<string, string> = {
  demo: "Offline Demo Engine",
  openai: "OpenAI GPT",
  gemini: "Google Gemini",
  groq: "Groq Llama",
};

export default function DashboardPage() {
  const router = useRouter();
  const [analyses, setAnalyses] = useState<ResumeAnalysisSummary[]>([]);
  const [sessions, setSessions] = useState<InterviewSessionSummary[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [demoLoading, setDemoLoading] = useState(false);
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [trackCategory, setTrackCategory] = useState<TrackCategory>("All");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [healthRes, analysesRes, sessionsRes, analyticsRes] = await Promise.all([
          checkBackendHealth(),
          listResumeAnalyses(8).catch(() => []),
          listInterviewSessions(8).catch(() => []),
          getAnalyticsSummary().catch(() => null),
        ]);
        if (!active) return;
        setHealth(healthRes);
        setAnalyses(analysesRes);
        setSessions(sessionsRes);
        setAnalytics(analyticsRes);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const handleInstantDemo = async (track: TargetTrack = "Off-Campus SDE-1") => {
    setError(null);
    setDemoLoading(true);
    try {
      const analysis = await analyzeSampleResume({ targetTrack: track });
      if (analysis.resume_id && analysis.job_target_id) {
        const started = await startInterview({
          resumeId: analysis.resume_id,
          jobTargetId: analysis.job_target_id,
        });
        router.push(`/interview/${started.session_id}`);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not launch instant demo."
      );
      setDemoLoading(false);
    }
  };

  const handleLaunchFromAnalysis = async (analysis: ResumeAnalysisSummary) => {
    setError(null);
    setLaunchingId(analysis.analysis_id);
    try {
      const started = await startInterview({
        resumeId: analysis.resume_id,
        jobTargetId: analysis.job_target_id,
      });
      router.push(`/interview/${started.session_id}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not start interview."
      );
      setLaunchingId(null);
    }
  };

  const completedScores = sessions
    .filter((s) => s.status === "completed" && typeof s.overall_score === "number")
    .map((s) => s.overall_score as number);
  const avgInterview =
    completedScores.length > 0
      ? Math.round(
          completedScores.reduce((a, b) => a + b, 0) / completedScores.length
        )
      : null;
  const avgMatch =
    analyses.length > 0
      ? Math.round(
          analyses.reduce((a, b) => a + b.match_score, 0) / analyses.length
        )
      : null;

  const providerKey = health?.metadata?.ai_provider || "demo";

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 space-y-8">
      {/* Crisp Minimal Header */}
      <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                !health
                  ? "bg-rose-500"
                  : providerKey === "demo"
                  ? "bg-amber-500"
                  : "bg-emerald-500"
              )}
            />
            {health
              ? `${PROVIDER_NAMES[providerKey] || providerKey} · ${
                  health.metadata?.database_backend || "ready"
                }`
              : "Backend offline — run uvicorn on :8000"}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Overview
          </h1>
          <p className="text-sm text-muted-foreground">
            Resume tailoring, adaptive technical interviews, and post-session scorecards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleInstantDemo("Off-Campus SDE-1")}
            disabled={demoLoading}
            className="gap-1.5 h-9"
          >
            {demoLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Zap className="h-3.5 w-3.5 text-primary" />
            )}
            Instant Demo Interview
          </Button>
          <Link href="/resume-studio">
            <Button size="sm" className="gap-1.5 h-9">
              <Upload className="h-3.5 w-3.5" />
              New Analysis
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Bento Grid Top Metrics + Engine Tile */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-5 space-y-2">
          <p className="text-xs font-medium text-muted-foreground">
            Tailored Resumes
          </p>
          <p className="text-3xl font-semibold tracking-tight tabular-nums">
            {analyses.length}
          </p>
          <p className="text-[11px] text-muted-foreground">
            Avg match{" "}
            <span className="font-mono text-foreground">
              {avgMatch !== null ? `${avgMatch}%` : "—"}
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 space-y-2">
          <p className="text-xs font-medium text-muted-foreground">
            Mock Sessions
          </p>
          <p className="text-3xl font-semibold tracking-tight tabular-nums">
            {sessions.length}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {completedScores.length} completed scorecards
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 space-y-2">
          <p className="text-xs font-medium text-muted-foreground">
            Interview Avg
          </p>
          <p className="text-3xl font-semibold tracking-tight tabular-nums">
            {avgInterview !== null ? (
              <>
                {avgInterview}
                <span className="text-base font-normal text-muted-foreground">
                  /100
                </span>
              </>
            ) : (
              "—"
            )}
          </p>
          <p className="text-[11px] text-muted-foreground">
            Adaptive 6-turn rubric
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card bg-hairline-grid p-5 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              AI Runtime
            </span>
            <Sparkles className="h-3.5 w-3.5 text-primary" />
          </div>
          <div>
            <p className="text-sm font-semibold">
              {PROVIDER_NAMES[providerKey] || providerKey}
            </p>
            <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">
              {health?.metadata?.chat_model || "auto · demo fallback"}
            </p>
          </div>
        </div>
      </section>

      {/* Progress Analytics, Score Trend & 12-Week Streak Heatmap */}
      <AnalyticsPanel analytics={analytics} />

      {/* Bento Row: Target Tracks across ALL domains */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Interview Tracks ({TARGET_TRACKS.length})
          </h2>
          <div className="flex flex-wrap gap-1">
            {TRACK_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setTrackCategory(cat)}
                className={cn(
                  "rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors",
                  trackCategory === cat
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                )}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TARGET_TRACKS.filter(
            (t) => trackCategory === "All" || t.category === trackCategory
          ).map((track) => {
            const Icon = TRACK_ICON_MAP[track.value] || Layers;
            return (
              <div
                key={track.value}
                className="group flex flex-col justify-between rounded-xl border border-border bg-card p-5 transition-colors hover:border-foreground/25"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-foreground">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        {track.category}
                      </span>
                      <button
                        type="button"
                        disabled={demoLoading}
                        onClick={() => handleInstantDemo(track.value)}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      >
                        <Play className="h-3 w-3" /> Demo
                      </button>
                    </div>
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold">{track.label}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {track.subtitle}
                    </p>
                  </div>
                </div>
                <Link
                  href={`/resume-studio?track=${encodeURIComponent(track.value)}`}
                  className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  Tailor resume
                  <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* Hairline Data Tables: Analyses & Sessions */}
      <section className="grid gap-6 lg:grid-cols-2">
        {/* Recent Analyses */}
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            <h2 className="text-sm font-semibold">Recent Analyses</h2>
            <Link
              href="/resume-studio"
              className="text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              + Analyze PDF
            </Link>
          </div>
          {loading ? (
            <div className="flex items-center justify-center py-12 text-xs text-muted-foreground">
              <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
              Loading...
            </div>
          ) : analyses.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <FileText className="mx-auto h-6 w-6 text-muted-foreground/60" />
              <p className="text-xs text-muted-foreground">
                No resume analyses yet. Upload a PDF or launch an instant demo.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={() => handleInstantDemo("Off-Campus SDE-1")}
              >
                Try sample resume
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {analyses.map((item) => (
                <div
                  key={item.analysis_id}
                  className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-muted/40"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium">
                      {item.job_title}
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {item.target_track} · {formatRelativeDate(item.created_at)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-mono text-xs tabular-nums text-foreground mr-1">
                      {Math.round(item.match_score)}%
                    </span>
                    <Link href={`/resume-builder?analysisId=${item.analysis_id}`}>
                      <Button variant="ghost" size="sm" className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground">
                        PDF
                      </Button>
                    </Link>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={launchingId === item.analysis_id}
                      onClick={() => handleLaunchFromAnalysis(item)}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      {launchingId === item.analysis_id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        "Start"
                      )}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Interview History */}
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            <h2 className="text-sm font-semibold">Interview Sessions</h2>
            <span className="font-mono text-[11px] text-muted-foreground">
              {sessions.length} total
            </span>
          </div>
          {loading ? (
            <div className="flex items-center justify-center py-12 text-xs text-muted-foreground">
              <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
              Loading...
            </div>
          ) : sessions.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <Sparkles className="mx-auto h-6 w-6 text-muted-foreground/60" />
              <p className="text-xs text-muted-foreground">
                No sessions yet. Run an analysis to unlock adaptive mock interviews.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {sessions.map((session) => (
                <Link
                  key={session.session_id}
                  href={
                    session.status === "completed"
                      ? `/scorecard/${session.session_id}`
                      : `/interview/${session.session_id}`
                  }
                  className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-muted/40"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={cn(
                        "h-1.5 w-1.5 shrink-0 rounded-full",
                        session.status === "completed"
                          ? "bg-emerald-500"
                          : "bg-primary animate-pulse"
                      )}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium">
                        {session.job_title}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {session.status === "completed"
                          ? "Completed"
                          : `Turn ${session.current_turn}/${session.max_turns}`}{" "}
                        · L{session.current_difficulty}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                    {session.status === "completed" &&
                      typeof session.overall_score === "number" && (
                        <span className="font-mono font-medium text-foreground tabular-nums">
                          {Math.round(session.overall_score)}/100
                        </span>
                      )}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
