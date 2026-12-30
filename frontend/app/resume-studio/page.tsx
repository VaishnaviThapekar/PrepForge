"use client";

import { Suspense, useCallback, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Check,
  FileCheck2,
  FileText,
  Loader2,
  Mic,
  Sparkles,
  Upload,
  X,
  Zap,
} from "lucide-react";
import {
  analyzeResume,
  analyzeSampleResume,
  startInterview,
  updateAcceptedBullets,
} from "@/lib/api";
import type { GapAnalysisResult, TargetTrack, TrackCategory } from "@/lib/types";
import { TARGET_TRACKS, TRACK_CATEGORIES } from "@/lib/types";
import { cn, formatFileSize } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MatchGauge } from "@/components/resume/match-gauge";
import { BulletComparisonCard } from "@/components/resume/bullet-comparison-card";

function ResumeStudioContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const paramTrack = searchParams.get("track") as TargetTrack | null;
  const initialTrack: TargetTrack = TARGET_TRACKS.some(
    (t) => t.value === paramTrack
  )
    ? (paramTrack as TargetTrack)
    : "Off-Campus SDE-1";

  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<TrackCategory>("All");
  const [targetTrack, setTargetTrack] = useState<string>(initialTrack);
  const [customTrackMode, setCustomTrackMode] = useState(false);
  const [jobTitle, setJobTitle] = useState("");
  const [company, setCompany] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [startingInterview, setStartingInterview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GapAnalysisResult | null>(null);
  const [acceptedIndices, setAcceptedIndices] = useState<Set<number>>(new Set());
  const [copiedKeyword, setCopiedKeyword] = useState<string | null>(null);

  const handleSelectedFile = useCallback((candidate: File | null) => {
    if (!candidate) return;
    if (
      !candidate.name.toLowerCase().endsWith(".pdf") &&
      candidate.type !== "application/pdf"
    ) {
      setError("Please upload a valid .pdf resume.");
      return;
    }
    if (candidate.size > 10 * 1024 * 1024) {
      setError("File exceeds the 10 MB size limit.");
      return;
    }
    setError(null);
    setFile(candidate);
  }, []);

  const handleAnalyze = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!file) {
      setError("Upload a PDF resume or click 'Try Sample Resume'.");
      return;
    }
    if (jobDescription.trim().length < 20) {
      setError("Paste a job description (at least 20 characters).");
      return;
    }
    setError(null);
    setAnalyzing(true);
    try {
      const analysis = await analyzeResume({
        file,
        jobDescription,
        targetTrack,
        jobTitle: jobTitle || targetTrack,
        company,
      });
      setResult(analysis);
      setAcceptedIndices(new Set(analysis.accepted_bullet_indices ?? []));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Resume analysis request failed."
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleTrySample = async () => {
    setError(null);
    setAnalyzing(true);
    try {
      const analysis = await analyzeSampleResume({
        targetTrack,
        jobDescription: jobDescription.trim() || undefined,
      });
      setResult(analysis);
      setAcceptedIndices(new Set(analysis.accepted_bullet_indices ?? []));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Sample analysis failed."
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleToggleAccept = async (index: number) => {
    const next = new Set(acceptedIndices);
    if (next.has(index)) next.delete(index);
    else next.add(index);
    setAcceptedIndices(next);
    if (result?.analysis_id) {
      try {
        await updateAcceptedBullets(result.analysis_id, Array.from(next));
      } catch {
        // Optimistic UI state retained
      }
    }
  };

  const handleCopyKeyword = async (keyword: string) => {
    try {
      await navigator.clipboard.writeText(keyword);
      setCopiedKeyword(keyword);
      setTimeout(() => setCopiedKeyword(null), 1400);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleStartInterview = async () => {
    if (!result?.resume_id || !result?.job_target_id) return;
    setError(null);
    setStartingInterview(true);
    try {
      const started = await startInterview({
        resumeId: result.resume_id,
        jobTargetId: result.job_target_id,
      });
      router.push(`/interview/${started.session_id}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to start mock interview."
      );
      setStartingInterview(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            Resume Studio
          </h1>
          <p className="text-sm text-muted-foreground">
            Compare your resume against a target JD and review diff-style bullet rewrites.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={analyzing}
            onClick={handleTrySample}
            className="gap-1.5 h-9"
          >
            <Zap className="h-3.5 w-3.5 text-primary" />
            Try Sample Resume
          </Button>
          {result?.analysis_id && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                router.push(`/resume-builder?analysisId=${result.analysis_id}`)
              }
              className="gap-1.5 h-9"
            >
              <FileCheck2 className="h-3.5 w-3.5 text-emerald-500" />
              Export ATS PDF
            </Button>
          )}
          {result?.resume_id && result?.job_target_id && (
            <Button
              size="sm"
              onClick={handleStartInterview}
              disabled={startingInterview}
              className="gap-1.5 h-9"
            >
              {startingInterview ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Mic className="h-3.5 w-3.5" />
              )}
              Start Mock Interview
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* LEFT: Minimalist Input Composer */}
        <form
          onSubmit={handleAnalyze}
          className="lg:col-span-5 space-y-5 rounded-xl border border-border bg-card p-5"
        >
          {/* Category Filter + 10 Multi-Domain Tracks + Custom Role */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Target Domain &amp; Track
              </label>
              <button
                type="button"
                onClick={() => {
                  setCustomTrackMode((m) => !m);
                  if (!customTrackMode) setTargetTrack("");
                  else setTargetTrack("Off-Campus SDE-1");
                }}
                className="text-[11px] font-medium text-primary hover:underline"
              >
                {customTrackMode ? "Pick preset track" : "+ Custom role"}
              </button>
            </div>

            {customTrackMode ? (
              <Input
                value={targetTrack}
                onChange={(e) => setTargetTrack(e.target.value)}
                placeholder="e.g. Biomedical Engineer, Finance Analyst, Civil Site Lead..."
                className="h-9 text-xs"
              />
            ) : (
              <>
                <div className="flex flex-wrap gap-1">
                  {TRACK_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={cn(
                        "rounded px-2 py-0.5 text-[10px] font-medium transition-colors",
                        categoryFilter === cat
                          ? "bg-foreground text-background"
                          : "bg-muted text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="grid max-h-[210px] grid-cols-1 gap-1 overflow-y-auto rounded-lg border border-border bg-muted/50 p-1">
                  {TARGET_TRACKS.filter(
                    (t) => categoryFilter === "All" || t.category === categoryFilter
                  ).map((track) => {
                    const active = targetTrack === track.value;
                    return (
                      <button
                        key={track.value}
                        type="button"
                        onClick={() => setTargetTrack(track.value)}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-md px-3 py-1.5 text-left text-xs font-medium transition-all",
                          active
                            ? "bg-background text-foreground shadow-sm border border-border/80"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <span className="truncate">{track.label}</span>
                        <span className="shrink-0 flex items-center gap-1.5 text-[10px] font-normal text-muted-foreground">
                          <span className="hidden sm:inline">{track.category}</span>
                          {active && (
                            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* PDF Dropzone */}
          <div className="space-y-2">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Resume PDF
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => handleSelectedFile(e.target.files?.[0] ?? null)}
            />
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                handleSelectedFile(e.dataTransfer.files?.[0] ?? null);
              }}
              className={cn(
                "flex flex-col items-center justify-center rounded-lg border border-dashed p-5 text-center transition-colors cursor-pointer",
                dragging
                  ? "border-primary bg-primary/5"
                  : file
                  ? "border-emerald-500/40 bg-emerald-500/[0.03]"
                  : "border-border hover:border-foreground/30 hover:bg-muted/30"
              )}
            >
              {file ? (
                <div className="flex w-full items-center justify-between gap-2 text-left">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="h-4 w-4 text-emerald-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium">{file.name}</p>
                      <p className="font-mono text-[10px] text-muted-foreground">
                        {formatFileSize(file.size)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                    onClick={(e) => {
                      e.stopPropagation();
                      setFile(null);
                    }}
                    aria-label="Remove file"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <>
                  <Upload className="mb-2 h-4 w-4 text-muted-foreground" />
                  <p className="text-xs font-medium">
                    Drop PDF or click to browse
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Max 10 MB · parsed with PyMuPDF
                  </p>
                </>
              )}
            </div>
          </div>

          {/* Optional Metadata */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            <Input
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder="Role title (optional)"
              className="h-9 text-xs"
            />
            <Input
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Company / org (optional)"
              className="h-9 text-xs"
            />
          </div>

          {/* JD Textarea */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Job Description
              </label>
              <button
                type="button"
                onClick={() => {
                  const found = TARGET_TRACKS.find((t) => t.value === targetTrack);
                  setJobDescription(found?.sampleJd ?? TARGET_TRACKS[0].sampleJd);
                }}
                className="text-[11px] font-medium text-primary hover:underline"
              >
                Insert sample JD
              </button>
            </div>
            <Textarea
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste the job description or BARC/ISRO CS syllabus focus..."
              className="min-h-[150px] resize-y text-xs leading-relaxed"
            />
          </div>

          <Button
            type="submit"
            disabled={analyzing}
            className="w-full h-9 gap-1.5 text-xs"
          >
            {analyzing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Analyzing...
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                Analyze &amp; Tailor Resume
              </>
            )}
          </Button>
        </form>

        {/* RIGHT: Analysis Output Canvas */}
        <div className="lg:col-span-7 space-y-5">
          {!result && !analyzing && (
            <div className="flex min-h-[460px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card/40 bg-hairline-grid p-8 text-center">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-background">
                <Sparkles className="h-4 w-4 text-primary" />
              </div>
              <h2 className="text-sm font-semibold">Ready for Analysis</h2>
              <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-muted-foreground">
                Upload a resume PDF and job description on the left, or click{" "}
                <strong className="text-foreground">Try Sample Resume</strong> to
                preview diff-style rewrites and launch a mock interview instantly.
              </p>
            </div>
          )}

          {analyzing && (
            <div className="flex min-h-[420px] flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card p-8 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <p className="text-xs text-muted-foreground">
                Extracting text, computing 1536-dim cosine similarity, and generating bullet diffs...
              </p>
            </div>
          )}

          {result && !analyzing && (
            <>
              <div className="grid gap-4 md:grid-cols-[200px_1fr]">
                <div className="flex items-center justify-center rounded-xl border border-border bg-card p-5">
                  <MatchGauge
                    score={result.match_score}
                    cosineSimilarity={result.cosine_similarity}
                  />
                </div>

                <div className="rounded-xl border border-border bg-card p-5 space-y-4">
                  <div className="space-y-1">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Missing Keywords
                    </h2>
                    <p className="text-[11px] text-muted-foreground">
                      Click any chip to copy into your resume draft.
                    </p>
                  </div>

                  {result.missing_keywords.length === 0 ? (
                    <p className="text-xs text-emerald-600 dark:text-emerald-400">
                      Strong coverage — no major keywords missing.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {result.missing_keywords.map((kw) => {
                        const copied = copiedKeyword === kw;
                        return (
                          <button
                            key={kw}
                            type="button"
                            onClick={() => handleCopyKeyword(kw)}
                            className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium transition-colors hover:border-primary/50 hover:text-primary"
                          >
                            {copied && (
                              <Check className="h-3 w-3 text-emerald-500" />
                            )}
                            {copied ? "Copied" : kw}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {result.parsed_resume?.skills &&
                    result.parsed_resume.skills.length > 0 && (
                      <div className="border-t border-border pt-3">
                        <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Detected ({result.parsed_resume.skills.length})
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {result.parsed_resume.skills.slice(0, 12).map((s) => (
                            <span
                              key={s}
                              className="rounded bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground"
                            >
                              {s}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Suggested Bullet Diffs ({result.rewritten_bullets.length})
                  </h2>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {acceptedIndices.size}/{result.rewritten_bullets.length} accepted
                  </span>
                </div>

                {result.rewritten_bullets.map((bullet, idx) => (
                  <BulletComparisonCard
                    key={`${idx}-${bullet.original.slice(0, 20)}`}
                    index={idx}
                    bullet={bullet}
                    accepted={acceptedIndices.has(idx)}
                    onToggleAccept={handleToggleAccept}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ResumeStudioPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center text-xs text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading Resume Studio...
        </div>
      }
    >
      <ResumeStudioContent />
    </Suspense>
  );
}
