"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Link2,
  Loader2,
  Printer,
  Sparkles,
} from "lucide-react";
import { getScorecard } from "@/lib/api";
import type { ScorecardDetailResponse } from "@/lib/types";
import { cn, formatRelativeDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { MatchGauge } from "@/components/resume/match-gauge";

function barTone(score: number): string {
  if (score >= 75) return "bg-emerald-500";
  if (score >= 52) return "bg-primary";
  return "bg-amber-500";
}

export default function ScorecardPage() {
  const params = useParams<{ sessionId: string }>();
  const sessionId = params?.sessionId;

  const [data, setData] = useState<ScorecardDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedTurns, setExpandedTurns] = useState<Set<number>>(new Set([1]));
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
  const [reviewedTopics, setReviewedTopics] = useState<Set<string>>(new Set());
  const [copiedLink, setCopiedLink] = useState(false);

  const handleCopyShareLink = async () => {
    try {
      const shareUrl = `${window.location.origin}/scorecard/${sessionId}?view=share`;
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleDownloadMarkdown = () => {
    if (!data) return;
    const lines = [
      `# PrepForge Interview Scorecard — ${data.job_title}`,
      `- **Track:** ${data.target_track}`,
      `- **Overall Score:** ${data.final_scorecard.overall_score}/100`,
      `- **Turns Evaluated:** ${data.total_turns}`,
      "",
      "## Category Breakdown",
      ...Object.entries(data.final_scorecard.category_scores).map(([k, v]) => `- ${k}: ${v}/100`),
      "",
      "## Strengths",
      ...data.final_scorecard.strengths.map((s) => `- ${s}`),
      "",
      "## Focus Areas",
      ...data.final_scorecard.weaknesses.map((w) => `- ${w}`),
      "",
      "## Study Topics",
      ...data.final_scorecard.study_topics.map((t) => `- ${t}`),
      "",
      "## Question-by-Question Review",
      ...data.reviews.flatMap((r) => [
        `### Turn ${r.turn_number} (Level ${r.difficulty_level}) — ${r.topic || ""}`,
        `**Q:** ${r.question}`,
        `**Your Answer:** ${r.user_answer}`,
        `**Model Answer:** ${r.model_answer}`,
        "",
      ]),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `prepforge-scorecard-${sessionId}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    if (!sessionId) return;
    let active = true;
    getScorecard(sessionId)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Unable to load scorecard."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sessionId]);

  const toggleTurn = (turn: number) => {
    setExpandedTurns((prev) => {
      const next = new Set(prev);
      if (next.has(turn)) next.delete(turn);
      else next.add(turn);
      return next;
    });
  };

  const toggleTopicReviewed = (topic: string) => {
    setReviewedTopics((prev) => {
      const next = new Set(prev);
      if (next.has(topic)) next.delete(topic);
      else next.add(topic);
      return next;
    });
  };

  if (loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center text-xs text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-primary" />
        Compiling scorecard...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-3">
        <AlertCircle className="mx-auto h-6 w-6 text-rose-500" />
        <h1 className="text-base font-semibold">Scorecard Unavailable</h1>
        <p className="text-xs text-muted-foreground">
          {error || "Could not find this interview scorecard."}
        </p>
        <Link href="/dashboard">
          <Button variant="outline" size="sm">
            Back to Overview
          </Button>
        </Link>
      </div>
    );
  }

  const { final_scorecard: scorecard, reviews } = data;
  const categories = Object.entries(scorecard.category_scores || {});

  return (
    <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <Link
            href="/dashboard"
            className="no-print inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3 w-3" /> Overview
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Interview Scorecard
          </h1>
          <p className="text-xs text-muted-foreground">
            {data.target_track} · {data.job_title} · {data.total_turns} turns
            {data.completed_at ? ` · ${formatRelativeDate(data.completed_at)}` : ""}
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleCopyShareLink}
            className="h-9 gap-1.5 text-xs"
          >
            {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Link2 className="h-3.5 w-3.5" />}
            {copiedLink ? "Link Copied" : "Share Link"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleDownloadMarkdown}
            className="h-9 gap-1.5 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            Report .md
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="h-9 gap-1.5 text-xs"
          >
            <Printer className="h-3.5 w-3.5" />
            Export PDF
          </Button>
          <Link href="/resume-studio">
            <Button size="sm" className="h-9 gap-1.5 text-xs">
              <Sparkles className="h-3.5 w-3.5" />
              New Session
            </Button>
          </Link>
        </div>
      </div>

      {/* Bento Summary */}
      <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-card p-6">
          <MatchGauge score={scorecard.overall_score} />
        </div>

        <div className="rounded-xl border border-border bg-card p-6 space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Competency Breakdown
          </h2>
          <div className="space-y-3.5">
            {categories.map(([cat, score]) => (
              <div key={cat} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">{cat}</span>
                  <span className="font-mono text-muted-foreground tabular-nums">
                    {score}
                  </span>
                </div>
                <Progress
                  value={score}
                  className="h-1.5"
                  indicatorClassName={barTone(score)}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Strengths / Weaknesses Split */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Strengths
          </h2>
          <ul className="space-y-2 text-[13px] leading-relaxed">
            {scorecard.strengths.map((item, i) => (
              <li key={i} className="flex gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            Focus Areas
          </h2>
          <ul className="space-y-2 text-[13px] leading-relaxed">
            {scorecard.weaknesses.map((item, i) => (
              <li key={i} className="flex gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Interactive Study Topics */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Study Topics
          </h2>
          <span className="font-mono text-[11px] text-muted-foreground">
            {reviewedTopics.size}/{scorecard.study_topics.length} reviewed
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {scorecard.study_topics.map((topic) => {
            const selected = selectedTopic === topic;
            const done = reviewedTopics.has(topic);
            return (
              <button
                key={topic}
                type="button"
                onClick={() => setSelectedTopic(selected ? null : topic)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors",
                  done
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : selected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background hover:border-foreground/30"
                )}
              >
                {done && <Check className="h-3 w-3" />}
                {topic}
              </button>
            );
          })}
        </div>

        {selectedTopic && (
          <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/40 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs font-medium">{selectedTopic}</span>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={`https://www.geeksforgeeks.org/?s=${encodeURIComponent(
                  selectedTopic
                )}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button variant="outline" size="sm" className="h-7 gap-1 text-[11px]">
                  GeeksforGeeks <ExternalLink className="h-3 w-3" />
                </Button>
              </a>
              <Button
                size="sm"
                variant={reviewedTopics.has(selectedTopic) ? "secondary" : "default"}
                onClick={() => toggleTopicReviewed(selectedTopic)}
                className="h-7 text-[11px]"
              >
                <Check className="h-3 w-3" />
                {reviewedTopics.has(selectedTopic) ? "Reviewed" : "Mark done"}
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Expandable Q&A Review */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Question-by-Question Review
          </h2>
          <button
            type="button"
            className="no-print text-xs font-medium text-muted-foreground hover:text-foreground"
            onClick={() => {
              if (expandedTurns.size === reviews.length) {
                setExpandedTurns(new Set());
              } else {
                setExpandedTurns(new Set(reviews.map((r) => r.turn_number)));
              }
            }}
          >
            {expandedTurns.size === reviews.length ? "Collapse all" : "Expand all"}
          </button>
        </div>

        <div className="overflow-hidden rounded-xl border border-border bg-card divide-y divide-border">
          {reviews.map((review) => {
            const open = expandedTurns.has(review.turn_number);
            const score = review.evaluation?.score ?? null;

            return (
              <div key={review.turn_number}>
                <button
                  type="button"
                  onClick={() => toggleTurn(review.turn_number)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-muted/40"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 font-mono text-[10px] text-muted-foreground">
                      <span>T{review.turn_number}</span>
                      <span>·</span>
                      <span>L{review.difficulty_level}</span>
                      {review.topic && (
                        <>
                          <span>·</span>
                          <span className="font-sans">{review.topic}</span>
                        </>
                      )}
                    </div>
                    <p className="line-clamp-1 text-sm font-medium">
                      {review.question}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    {score !== null && (
                      <span
                        className={cn(
                          "rounded border px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums",
                          score >= 8
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : score >= 5
                            ? "border-border bg-muted text-foreground"
                            : "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                        )}
                      >
                        {score}/10
                      </span>
                    )}
                    {open ? (
                      <ChevronUp className="h-4 w-4 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-muted-foreground" />
                    )}
                  </div>
                </button>

                {open && (
                  <div className="space-y-4 border-t border-border bg-muted/20 px-5 py-5 text-[13px]">
                    <div className="space-y-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Question
                      </p>
                      <p className="leading-relaxed">{review.question}</p>
                    </div>

                    <div className="rounded-lg border border-border bg-card p-4 space-y-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Your Response
                      </p>
                      <p className="leading-relaxed whitespace-pre-wrap">
                        {review.user_answer}
                      </p>
                      {review.code_snippet && (
                        <pre className="overflow-x-auto rounded-md border border-border bg-zinc-950 p-3 font-mono text-xs text-zinc-100">
                          <code>{review.code_snippet}</code>
                        </pre>
                      )}
                    </div>

                    {review.model_answer && (
                      <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/[0.04] p-4 space-y-1.5">
                        <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                          <Sparkles className="h-3 w-3" /> Model Answer
                        </p>
                        <p className="leading-relaxed whitespace-pre-wrap">
                          {review.model_answer}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
