"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Code2,
  Cpu,
  FileText,
  Layers,
  Loader2,
  Mic,
  Moon,
  Server,
  Sparkles,
  Sun,
  XCircle,
  Zap,
} from "lucide-react";
import { analyzeSampleResume, startInterview } from "@/lib/api";
import type { TargetTrack } from "@/lib/types";
import { useTheme } from "@/components/layout/theme-provider";
import { InteractiveShowcase } from "@/components/landing/interactive-showcase";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const TRACK_DETAILS: Record<
  TargetTrack,
  {
    icon: React.ComponentType<{ className?: string }>;
    tagline: string;
    topics: string[];
    samplePrompt: string;
    evalFocus: string;
  }
> = {
  "Off-Campus SDE-1": {
    icon: Layers,
    tagline: "Product-company interviews built around DSA, APIs, and project ownership.",
    topics: ["Arrays & Hashing", "Graphs & DP", "SQL Indexing", "LRU Cache", "Rate Limiting"],
    samplePrompt:
      "Design an LRU Cache supporting get(key) and put(key, value) in O(1) time. Code it in Python, C++, or Java inside the sandbox.",
    evalFocus: "Complexity rigor, edge-case awareness, clean modular code, and quantified impact.",
  },
  "BARC/ISRO CS": {
    icon: Cpu,
    tagline: "Scientific Officer CS prep grounded in core textbook fundamentals.",
    topics: ["Virtual Memory & TLB", "BCNF / 3NF Proofs", "TCP Reno", "RISC Pipelining", "Banker's Algorithm"],
    samplePrompt:
      "With a 2-level page table, 100 ns memory, 10 ns TLB lookup, and 90% hit rate, derive the EMAT and explain thrashing.",
    evalFocus: "Mathematical accuracy, OS/DBMS/CN/COA depth, and formal CS definitions.",
  },
  "Backend Engineer": {
    icon: Server,
    tagline: "Production backend systems, PostgreSQL internals, and tail-latency debugging.",
    topics: ["PostgreSQL MVCC", "Covering Indexes", "Cache Stampedes", "Idempotency & DLQs", "p99 Tracing"],
    samplePrompt:
      "Your average API latency is 45 ms, yet p99 spiked to 2.4 s. Which metrics, traces, and DB locks do you inspect first?",
    evalFocus: "Concurrency safety, failure modes, observability, and database internals.",
  },
};

const TEASER_QUIZ = {
  subject: "BARC/ISRO CS · Operating Systems",
  prompt:
    "Which Coffman condition is eliminated by imposing a strict global ordering on lock acquisition?",
  options: ["Mutual Exclusion", "Hold and Wait", "No Preemption", "Circular Wait"],
  correct: 3,
  explanation:
    "If every thread acquires locks in strictly increasing ID order, cycles can never form in the wait-for graph — breaking Circular Wait.",
};

const STACK_ITEMS = [
  "Next.js 15",
  "FastAPI",
  "PostgreSQL + pgvector",
  "Monaco Editor",
  "Web Speech API",
  "OpenAI · Gemini · Groq",
];

export default function LandingPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [selectedTrack, setSelectedTrack] = useState<TargetTrack>("Off-Campus SDE-1");
  const [launching, setLaunching] = useState(false);
  const [quizPick, setQuizPick] = useState<number | null>(null);
  const [launchError, setLaunchError] = useState<string | null>(null);

  const handleInstantLaunch = async (track: TargetTrack) => {
    setLaunchError(null);
    setLaunching(true);
    try {
      const analysis = await analyzeSampleResume({ targetTrack: track });
      if (analysis.resume_id && analysis.job_target_id) {
        const started = await startInterview({
          resumeId: analysis.resume_id,
          jobTargetId: analysis.job_target_id,
        });
        router.push(`/interview/${started.session_id}`);
      }
    } catch {
      setLaunchError("Start the backend on :8000 first, or explore Resume Studio directly.");
      setLaunching(false);
    }
  };

  const trackMeta = TRACK_DETAILS[selectedTrack];
  const TrackIcon = trackMeta.icon;

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Sticky Minimal Glass Navbar */}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-6 w-6 items-center justify-center rounded-md bg-foreground text-background">
              <svg viewBox="0 0 16 16" fill="none" className="h-3.5 w-3.5" aria-hidden="true">
                <path
                  d="M3 3.5h10M3 8h6.5M3 12.5h4.5"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle cx="12.5" cy="11.5" r="2" fill="hsl(var(--primary))" />
              </svg>
            </div>
            <span className="text-sm font-semibold tracking-tight">PrepForge</span>
          </Link>

          <nav className="hidden items-center gap-6 text-xs font-medium text-muted-foreground md:flex">
            <a href="#demo" className="transition-colors hover:text-foreground">
              Interactive Demo
            </a>
            <a href="#tracks" className="transition-colors hover:text-foreground">
              Tracks
            </a>
            <a href="#workflow" className="transition-colors hover:text-foreground">
              Workflow
            </a>
            <Link href="/practice" className="transition-colors hover:text-foreground">
              CS Practice
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="rounded-md p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
            <Link href="/dashboard">
              <Button variant="ghost" size="sm" className="h-8 text-xs">
                Open App
              </Button>
            </Link>
            <Link href="/resume-studio" className="hidden sm:inline-flex">
              <Button size="sm" className="h-8 gap-1 text-xs">
                Start Free
                <ArrowRight className="h-3 w-3" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* HERO SECTION */}
      <section className="relative overflow-hidden border-b border-border">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(ellipse_60%_50%_at_50%_-10%,hsl(var(--primary)/0.22),transparent)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-hairline-grid opacity-45 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]"
        />

        <div className="relative mx-auto max-w-6xl px-5 pt-16 pb-20 sm:px-8 sm:pt-24">
          <div className="mx-auto max-w-3xl text-center space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card/80 px-3 py-1 text-[11px] font-medium text-muted-foreground backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Built for Off-Campus SDE-1 &amp; BARC/ISRO CS · Works in Demo Mode
            </div>

            <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl leading-[1.08]">
              Tailor your resume.
              <br />
              <span className="text-muted-foreground">Master the live interview.</span>
            </h1>

            <p className="mx-auto max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              An interactive engineering prep platform combining semantic resume diffs,
              adaptive AI voice interviews, a live Python Monaco sandbox, and CS
              flashcards — all in one crisp workspace.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Button
                size="lg"
                onClick={() => handleInstantLaunch("Off-Campus SDE-1")}
                disabled={launching}
                className="h-10 gap-2 px-5 text-sm"
              >
                {launching ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Zap className="h-4 w-4" />
                )}
                Try Instant Mock Interview
              </Button>
              <Link href="/resume-studio">
                <Button variant="outline" size="lg" className="h-10 gap-2 px-5 text-sm">
                  Open Resume Studio
                  <ArrowUpRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>

            {launchError && (
              <p className="text-xs text-amber-600 dark:text-amber-400">{launchError}</p>
            )}
          </div>

          {/* Interactive Live App Preview */}
          <div id="demo" className="mx-auto mt-14 max-w-5xl scroll-mt-20">
            <InteractiveShowcase />
          </div>

          {/* Tech Stack Strip */}
          <div className="mt-12 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-xs font-mono text-muted-foreground">
            {STACK_ITEMS.map((item) => (
              <span key={item} className="opacity-75">
                {item}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* INTERACTIVE TRACK EXPLORER */}
      <section id="tracks" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20 sm:px-8 space-y-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
              Specialized Tracks
            </p>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Calibrated for your exact target bar
            </h2>
          </div>

          <div className="inline-flex flex-wrap rounded-lg border border-border bg-muted/50 p-1">
            {(Object.keys(TRACK_DETAILS) as TargetTrack[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setSelectedTrack(t)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  selectedTrack === t
                    ? "bg-background text-foreground shadow-sm border border-border/80"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 rounded-2xl border border-border bg-card p-6 sm:p-8 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-background">
                <TrackIcon className="h-5 w-5 text-primary" />
              </div>
              <div>
                <h3 className="text-base font-semibold">{selectedTrack}</h3>
                <p className="text-xs text-muted-foreground">{trackMeta.tagline}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {trackMeta.topics.map((topic) => (
                <span
                  key={topic}
                  className="rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium"
                >
                  {topic}
                </span>
              ))}
            </div>

            <div className="border-t border-border pt-4 text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">Graded on: </span>
              {trackMeta.evalFocus}
            </div>
          </div>

          <div className="flex flex-col justify-between gap-5 rounded-xl border border-border bg-background p-5">
            <div className="space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Sample Interview Question
              </p>
              <p className="border-l-2 border-primary pl-3 text-sm leading-relaxed">
                {trackMeta.samplePrompt}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                onClick={() => handleInstantLaunch(selectedTrack)}
                disabled={launching}
                className="gap-1.5 text-xs"
              >
                <Zap className="h-3.5 w-3.5" />
                Launch Track Demo
              </Button>
              <Link href={`/resume-studio?track=${encodeURIComponent(selectedTrack)}`}>
                <Button variant="outline" size="sm" className="text-xs">
                  Tailor Resume
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* BENTO WORKFLOW SECTION */}
      <section id="workflow" className="border-y border-border bg-card/40">
        <div className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20 sm:px-8 space-y-10">
          <div className="max-w-xl space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
              End-to-End Flow
            </p>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Three focused steps from PDF to offer-ready
            </h2>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {[
              {
                num: "01",
                title: "Resume Diff Studio",
                desc: "Extract PDF text with PyMuPDF, compute 1536-dim cosine similarity, spot missing JD keywords, and accept diff-style XYZ bullet rewrites.",
                href: "/resume-studio",
                cta: "Open Studio",
                icon: FileText,
              },
              {
                num: "02",
                title: "Voice + Code Interview",
                desc: "6 adaptive turns that shift difficulty (L1–L5) silently, stream follow-ups via SSE, speak questions aloud, and run Python live in Monaco.",
                href: "/dashboard",
                cta: "Start Session",
                icon: Code2,
              },
              {
                num: "03",
                title: "Scorecard & Practice Hub",
                desc: "Inspect competency bars, turn-by-turn model answers, clickable study topics, and drill flashcards & MCQs across core CS subjects.",
                href: "/practice",
                cta: "Open Practice Hub",
                icon: BookOpen,
              },
            ].map((step) => {
              const Icon = step.icon;
              return (
                <Link
                  key={step.num}
                  href={step.href}
                  className="group flex flex-col justify-between rounded-xl border border-border bg-card p-6 transition-colors hover:border-foreground/25"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs text-muted-foreground">
                        {step.num}
                      </span>
                      <Icon className="h-4 w-4 text-primary" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold">{step.title}</h3>
                      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                        {step.desc}
                      </p>
                    </div>
                  </div>
                  <span className="mt-6 inline-flex items-center gap-1 text-xs font-medium text-primary">
                    {step.cta}
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* INTERACTIVE MINI QUIZ TEASER */}
      <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <div className="grid gap-8 rounded-2xl border border-border bg-card p-6 sm:p-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
              <Sparkles className="h-3 w-3 text-primary" />
              Try a Live Question
            </span>
            <h2 className="text-2xl font-semibold tracking-tight">
              Test your CS fundamentals right here
            </h2>
            <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
              Drill OS, DBMS, Computer Networks, COA, DSA, and System Design with
              instant explanations and keyboard-driven flashcards.
            </p>
            <div className="pt-2">
              <Link href="/practice">
                <Button variant="outline" size="sm" className="gap-1.5 text-xs">
                  Open Full Practice Hub
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-background p-5 space-y-4">
            <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              {TEASER_QUIZ.subject}
            </p>
            <p className="text-sm font-medium leading-relaxed">
              {TEASER_QUIZ.prompt}
            </p>
            <div className="grid gap-2">
              {TEASER_QUIZ.options.map((opt, idx) => {
                const answered = quizPick !== null;
                const isCorrect = idx === TEASER_QUIZ.correct;
                const isPicked = idx === quizPick;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setQuizPick(idx)}
                    className={cn(
                      "flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left text-xs font-medium transition-colors",
                      !answered && "border-border hover:border-foreground/30",
                      answered && isCorrect && "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                      answered && isPicked && !isCorrect && "border-rose-500/50 bg-rose-500/10 text-rose-700 dark:text-rose-300",
                      answered && !isCorrect && !isPicked && "border-border opacity-55"
                    )}
                  >
                    <span>
                      <span className="mr-2 font-mono text-muted-foreground">
                        {String.fromCharCode(65 + idx)}.
                      </span>
                      {opt}
                    </span>
                    {answered && isCorrect && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
                    {answered && isPicked && !isCorrect && <XCircle className="h-4 w-4 text-rose-500" />}
                  </button>
                );
              })}
            </div>
            {quizPick !== null && (
              <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                <strong className="text-foreground">Explanation: </strong>
                {TEASER_QUIZ.explanation}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-border bg-card/40">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-8 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-foreground">PrepForge</span>
            <span>·</span>
            <span>AI Technical Interview &amp; Resume Tailoring Platform</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/dashboard" className="hover:text-foreground">
              Overview
            </Link>
            <Link href="/resume-studio" className="hover:text-foreground">
              Resume Studio
            </Link>
            <Link href="/practice" className="hover:text-foreground">
              Practice
            </Link>
            <a
              href="https://github.com/VaishnaviThapekar/PrepForge"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-foreground"
            >
              GitHub <ArrowUpRight className="h-3 w-3" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
