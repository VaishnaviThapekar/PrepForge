"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Brain,
  Building2,
  CheckCircle2,
  Cloud,
  Code2,
  Cog,
  Cpu,
  FileText,
  Layers,
  Loader2,
  Mic,
  Moon,
  Palette,
  Server,
  Sparkles,
  Sun,
  TrendingUp,
  XCircle,
  Zap,
} from "lucide-react";
import { analyzeSampleResume, startInterview } from "@/lib/api";
import type { TargetTrack, TrackCategory } from "@/lib/types";
import { TARGET_TRACKS, TRACK_CATEGORIES } from "@/lib/types";
import { COLOR_PALETTES, useTheme } from "@/components/layout/theme-provider";
import { InteractiveShowcase } from "@/components/landing/interactive-showcase";
import { AnimatedCounter, Reveal } from "@/components/landing/reveal";
import { TiltCard } from "@/components/ui/motion-effects";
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

const FEATURE_CARDS = [
  {
    num: "01",
    title: "Resume Diff Studio",
    subtitle: "Semantic Gap Analysis",
    desc: "Extract PDF text with PyMuPDF, compute 1536-dim cosine similarity, spot missing keywords, and accept diff-style XYZ bullet rewrites.",
    href: "/resume-studio",
    cta: "Open Studio",
    image: "/images/feature-resume-studio.jpg",
    alt: "3D glassmorphic illustration of AI resume scanning and radial score gauge",
    icon: FileText,
  },
  {
    num: "02",
    title: "Voice + Code Interview",
    subtitle: "Adaptive Live Workspace",
    desc: "6 adaptive turns shifting difficulty L1–L5 silently, streaming follow-ups via SSE, reading questions aloud, and executing Python in Monaco.",
    href: "/dashboard",
    cta: "Start Session",
    image: "/images/feature-live-interview.jpg",
    alt: "3D glassmorphic illustration of AI microphone orb connected to a code editor",
    icon: Code2,
  },
  {
    num: "03",
    title: "Scorecard & Practice Hub",
    subtitle: "Active Recall & Analytics",
    desc: "Review competency bars, turn-by-turn model answers, clickable study topics, and drill interactive CS flashcards & timed MCQs.",
    href: "/practice",
    cta: "Open Practice Hub",
    image: "/images/feature-cs-mastery.jpg",
    alt: "3D glassmorphic illustration of CS flashcards, microchip, graph nodes and progress bars",
    icon: BookOpen,
  },
];

const MARQUEE_TOPICS = [
  "Virtual Memory & TLB",
  "PyTorch & MLOps",
  "Kubernetes & Terraform",
  "Verilog & RTOS (ECE)",
  "SolidWorks & ANSYS FEA",
  "STAAD.Pro & IS 456",
  "A/B Testing & PRDs",
  "Figma Design Systems",
  "PostgreSQL MVCC",
  "LRU Cache O(1)",
  "Carnot Thermodynamics",
  "WCAG 2.2 Accessibility",
];

const TEASER_QUIZ = {
  subject: "BARC/ISRO CS · Operating Systems",
  prompt:
    "Which Coffman condition is eliminated by imposing a strict global ordering on lock acquisition?",
  options: ["Mutual Exclusion", "Hold and Wait", "No Preemption", "Circular Wait"],
  correct: 3,
  explanation:
    "If every thread acquires locks in strictly increasing ID order, cycles can never form in the wait-for graph — breaking Circular Wait.",
};

export default function LandingPage() {
  const router = useRouter();
  const { theme, palette, toggleTheme, setPalette } = useTheme();
  const [trackCategory, setTrackCategory] = useState<TrackCategory>("All");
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

  const trackMeta =
    TARGET_TRACKS.find((t) => t.value === selectedTrack) ?? TARGET_TRACKS[0];
  const TrackIcon = TRACK_ICON_MAP[trackMeta.value] ?? Layers;

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-clip">
      {/* Sticky Minimal Glass Navbar */}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="flex h-6 w-6 items-center justify-center rounded-md bg-foreground text-background transition-transform group-hover:scale-105">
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
            <a href="#features" className="transition-colors hover:text-foreground">
              Features
            </a>
            <a href="#demo" className="transition-colors hover:text-foreground">
              Live Demo
            </a>
            <a href="#tracks" className="transition-colors hover:text-foreground">
              Tracks
            </a>
            <Link href="/practice" className="transition-colors hover:text-foreground">
              CS Practice
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-1 rounded-full border border-border bg-card/70 px-2 py-1 lg:flex">
              {COLOR_PALETTES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPalette(p.id)}
                  title={p.label}
                  aria-label={`Switch to ${p.label} theme`}
                  className={cn(
                    "h-2.5 w-2.5 rounded-full transition-transform hover:scale-125",
                    palette === p.id ? "ring-1 ring-foreground ring-offset-1 ring-offset-background scale-110" : "opacity-65 hover:opacity-100"
                  )}
                  style={{ backgroundColor: p.swatch }}
                />
              ))}
            </div>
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

      {/* HERO SECTION WITH BESPOKE 3D VISUAL, AURORA DRIFT & FLOAT ANIMATIONS */}
      <section className="relative overflow-hidden border-b border-border">
        {/* Drifting dual aurora orbs */}
        <div
          aria-hidden="true"
          className="animate-aurora-a pointer-events-none absolute -top-32 left-1/4 h-[520px] w-[720px] rounded-full bg-[radial-gradient(ellipse_at_center,hsl(var(--primary)/0.26),transparent_70%)] blur-3xl"
        />
        <div
          aria-hidden="true"
          className="animate-aurora-b pointer-events-none absolute top-10 right-[-8%] h-[420px] w-[580px] rounded-full bg-[radial-gradient(ellipse_at_center,hsl(var(--primary)/0.18),transparent_70%)] blur-3xl"
        />
        {/* Rotating subtle orbital ring */}
        <div
          aria-hidden="true"
          className="animate-orbit-slow pointer-events-none absolute left-1/2 top-[340px] h-[720px] w-[720px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-primary/15"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-hairline-grid opacity-45 [mask-image:radial-gradient(ellipse_at_top,black_25%,transparent_75%)]"
        />

        <div className="relative mx-auto max-w-6xl px-5 pt-14 pb-16 sm:px-8 sm:pt-20">
          <div className="mx-auto max-w-3xl text-center space-y-5">
            <div className="animate-fade-up inline-flex items-center gap-2 rounded-full border border-border bg-card/85 px-3 py-1 text-[11px] font-medium text-muted-foreground backdrop-blur">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              Off-Campus SDE-1 &amp; BARC/ISRO CS · Zero-Key Demo Mode
            </div>

            <h1 className="animate-fade-up-delay-1 text-4xl font-semibold tracking-tight sm:text-6xl leading-[1.07]">
              Tailor your resume.
              <br />
              <span className="animate-shimmer-text">Master the live interview.</span>
            </h1>

            <p className="animate-fade-up-delay-2 mx-auto max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              An interactive engineering prep platform combining semantic resume diffs,
              adaptive AI voice interviews, a live Python Monaco sandbox, and CS
              flashcards — designed like a real-world engineering studio.
            </p>

            <div className="animate-fade-up-delay-3 flex flex-wrap items-center justify-center gap-3 pt-1">
              <Button
                size="lg"
                onClick={() => handleInstantLaunch("Off-Campus SDE-1")}
                disabled={launching}
                className="btn-sheen h-10 gap-2 px-5 text-sm shadow-lg shadow-primary/25 transition-transform hover:-translate-y-0.5 active:scale-[0.98]"
              >
                {launching ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Zap className="h-4 w-4" />
                )}
                Try Instant Mock Interview
              </Button>
              <Link href="/resume-studio">
                <Button
                  variant="outline"
                  size="lg"
                  className="h-10 gap-2 px-5 text-sm transition-transform hover:-translate-y-0.5"
                >
                  Open Resume Studio
                  <ArrowUpRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>

            {launchError && (
              <p className="text-xs text-amber-600 dark:text-amber-400">{launchError}</p>
            )}
          </div>

          {/* Centerpiece Generated Hero Illustration + 3D Tilt + Glowing Border */}
          <div className="animate-fade-up-delay-3 relative mx-auto mt-12 max-w-4xl">
            <TiltCard maxTilt={3.5} className="rounded-2xl">
              <div className="animate-border-glow relative overflow-hidden rounded-2xl border border-primary/25 bg-[#09090b]">
                <img
                  src="/images/hero-interview-visual.jpg"
                  alt="PrepForge AI technical interview studio with glowing voice sphere and floating UI panels"
                  className="w-full h-auto object-cover aspect-[16/9]"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#09090b] via-[#09090b]/40 to-transparent"
                />
              </div>
            </TiltCard>

            {/* Floating Glass Callout Chips */}
            <div className="animate-float hidden sm:flex absolute -left-4 top-10 items-center gap-2 rounded-xl border border-border bg-card/90 px-3 py-2 text-xs shadow-xl backdrop-blur-md">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-500/15 text-emerald-500">
                <CheckCircle2 className="h-3.5 w-3.5" />
              </span>
              <div className="leading-tight">
                <p className="font-semibold text-[11px]">Resume Match</p>
                <p className="font-mono text-[10px] text-emerald-500">86% · Strong Fit</p>
              </div>
            </div>

            <div className="animate-float-slow hidden sm:flex absolute -right-4 bottom-12 items-center gap-2 rounded-xl border border-border bg-card/90 px-3 py-2 text-xs shadow-xl backdrop-blur-md">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/15 text-primary">
                <Mic className="h-3.5 w-3.5" />
              </span>
              <div className="leading-tight">
                <p className="font-semibold text-[11px]">Adaptive Voice AI</p>
                <p className="font-mono text-[10px] text-primary">Level 4 · Streaming</p>
              </div>
            </div>
          </div>

          {/* Animated Count-Up Metrics */}
          <div className="mx-auto mt-14 grid max-w-3xl grid-cols-2 gap-6 sm:grid-cols-4 text-center">
            {[
              { target: 10, suffix: " tracks", label: "Eng, AI, Core & Design" },
              { target: 1536, suffix: "d", label: "Vector Embeddings" },
              { target: 9, suffix: " modes", label: "Code, SQL & Notes" },
              { target: 30, suffix: "+", label: "Practice Questions" },
            ].map((stat) => (
              <div key={stat.label} className="space-y-1">
                <p className="text-2xl font-semibold tracking-tight sm:text-3xl">
                  <AnimatedCounter target={stat.target} suffix={stat.suffix} />
                </p>
                <p className="text-[11px] font-medium text-muted-foreground">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* INFINITE SCROLLING TOPIC MARQUEE */}
      <div className="relative overflow-hidden border-b border-border bg-card/50 py-3.5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-20 bg-gradient-to-r from-background to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-20 bg-gradient-to-l from-background to-transparent"
        />
        <div className="animate-marquee gap-3">
          {[...MARQUEE_TOPICS, ...MARQUEE_TOPICS].map((topic, idx) => (
            <span
              key={`${topic}-${idx}`}
              className="inline-flex shrink-0 items-center gap-2 rounded-full border border-border bg-background px-3.5 py-1 text-xs font-medium text-muted-foreground"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-primary/70" />
              {topic}
            </span>
          ))}
        </div>
      </div>

      {/* VISUAL FEATURE SHOWCASE WITH 3 BESPOKE GENERATED ILLUSTRATIONS */}
      <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20 sm:px-8 space-y-10">
        <Reveal className="max-w-xl space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
            Visual Platform Tour
          </p>
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Every stage of interview prep, crafted end-to-end
          </h2>
        </Reveal>

        <div className="grid gap-5 md:grid-cols-3">
          {FEATURE_CARDS.map((card, idx) => {
            const Icon = card.icon;
            return (
              <Reveal key={card.num} delayMs={idx * 120}>
                <TiltCard maxTilt={5} className="h-full rounded-2xl">
                  <Link
                    href={card.href}
                    className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card transition-all duration-300 hover:border-primary/45 hover:shadow-xl hover:shadow-primary/10"
                  >
                    <div className="relative aspect-[4/3] overflow-hidden bg-[#09090b] border-b border-border">
                      <img
                        src={card.image}
                        alt={card.alt}
                        className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                      />
                      <span className="absolute left-3 top-3 rounded-full border border-white/15 bg-black/55 px-2.5 py-0.5 font-mono text-[10px] text-white/90 backdrop-blur-sm">
                        {card.num} · {card.subtitle}
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <Icon className="h-4 w-4 text-primary" />
                          <h3 className="text-base font-semibold">{card.title}</h3>
                        </div>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {card.desc}
                        </p>
                      </div>
                      <span className="mt-5 inline-flex items-center gap-1 text-xs font-medium text-primary">
                        {card.cta}
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                      </span>
                    </div>
                  </Link>
                </TiltCard>
              </Reveal>
            );
          })}
        </div>
      </section>

      {/* INTERACTIVE LIVE PRODUCT PREVIEW */}
      <section id="demo" className="border-y border-border bg-card/40">
        <div className="mx-auto max-w-5xl scroll-mt-20 px-5 py-20 sm:px-8 space-y-8">
          <Reveal className="text-center space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
              Interactive Sandbox
            </p>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Try the real workflows right in this preview
            </h2>
            <p className="mx-auto max-w-lg text-xs text-muted-foreground sm:text-sm">
              Accept bullet diffs to watch the score update, stream adaptive follow-up
              questions, or run Python live.
            </p>
          </Reveal>

          <Reveal delayMs={100} direction="scale">
            <InteractiveShowcase />
          </Reveal>
        </div>
      </section>

      {/* INTERACTIVE TRACK EXPLORER (10 Tracks across 4 Domains) */}
      <section id="tracks" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20 sm:px-8 space-y-6">
        <Reveal className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
              10 Specialized Tracks · Beyond Just Software
            </p>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Calibrated for every engineering &amp; product discipline
            </h2>
          </div>

          <div className="inline-flex flex-wrap rounded-lg border border-border bg-muted/50 p-1">
            {TRACK_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setTrackCategory(cat);
                  const first = TARGET_TRACKS.find(
                    (t) => cat === "All" || t.category === cat
                  );
                  if (first) setSelectedTrack(first.value);
                }}
                className={cn(
                  "rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors",
                  trackCategory === cat
                    ? "bg-background text-foreground shadow-sm border border-border/80"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {cat}
              </button>
            ))}
          </div>
        </Reveal>

        <div className="flex flex-wrap gap-1.5">
          {TARGET_TRACKS.filter(
            (t) => trackCategory === "All" || t.category === trackCategory
          ).map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => setSelectedTrack(t.value)}
              className={cn(
                "rounded-md border px-3 py-1.5 text-xs font-medium transition-colors",
                selectedTrack === t.value
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <Reveal delayMs={80}>
          <div className="grid gap-4 rounded-2xl border border-border bg-card p-6 sm:p-8 lg:grid-cols-[1.2fr_0.8fr]">
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-background">
                  <TrackIcon className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <h3 className="text-base font-semibold">{trackMeta.label}</h3>
                  <p className="text-xs text-muted-foreground">
                    {trackMeta.category} · {trackMeta.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {trackMeta.topics.map((topic) => (
                  <span
                    key={topic}
                    className="rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium transition-colors hover:border-primary/40"
                  >
                    {topic}
                  </span>
                ))}
              </div>

              <div className="border-t border-border pt-4 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">Sample JD keywords: </span>
                {trackMeta.sampleJd}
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
                  onClick={() => handleInstantLaunch(trackMeta.value)}
                  disabled={launching}
                  className="gap-1.5 text-xs"
                >
                  <Zap className="h-3.5 w-3.5" />
                  Launch Track Demo
                </Button>
                <Link href={`/resume-studio?track=${encodeURIComponent(trackMeta.value)}`}>
                  <Button variant="outline" size="sm" className="text-xs">
                    Tailor Resume
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* INTERACTIVE MINI QUIZ TEASER */}
      <section className="mx-auto max-w-6xl px-5 pb-20 sm:px-8">
        <Reveal>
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
                        "flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left text-xs font-medium transition-all",
                        !answered && "border-border hover:border-foreground/30 hover:translate-x-0.5",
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
        </Reveal>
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
