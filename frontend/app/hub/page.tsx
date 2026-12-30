"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Clock,
  Loader2,
  MessageSquareText,
  Sparkles,
  Timer,
  XCircle,
  Zap,
} from "lucide-react";
import {
  analyzeSampleResume,
  evaluateStarAnswer,
  generateCustomQuiz,
  listAptitudeQuestions,
  listCompanyPacks,
  startInterview,
} from "@/lib/api";
import type {
  CompanyPack,
  PracticeQuestion,
  StarEvalResponse,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";

type HubTab = "packs" | "aptitude" | "star" | "custom";

const STAR_PROMPTS = [
  "Tell me about a time you solved a difficult technical problem under a tight deadline.",
  "Describe a disagreement with a teammate or stakeholder and how you resolved it.",
  "Tell me about a project that didn't go as planned. What did you learn?",
  "Give an example of when you improved performance, quality, or efficiency on your own initiative.",
];

export default function PrepLabPage() {
  const router = useRouter();
  const [tab, setTab] = useState<HubTab>("packs");

  // Company / Exam Packs
  const [packs, setPacks] = useState<CompanyPack[]>([]);
  const [launchingPack, setLaunchingPack] = useState<string | null>(null);

  // Timed Aptitude
  const [aptCategory, setAptCategory] = useState("All");
  const [aptQuestions, setAptQuestions] = useState<PracticeQuestion[]>([]);
  const [aptIdx, setAptIdx] = useState(0);
  const [aptPick, setAptPick] = useState<number | null>(null);
  const [aptScore, setAptScore] = useState(0);
  const [aptTimeLeft, setAptTimeLeft] = useState(60);
  const [aptTimerActive, setAptTimerActive] = useState(false);

  // STAR Evaluator
  const [starPrompt, setStarPrompt] = useState(STAR_PROMPTS[0]);
  const [starAnswer, setStarAnswer] = useState("");
  const [starRole, setStarRole] = useState("Off-Campus SDE-1");
  const [starLoading, setStarLoading] = useState(false);
  const [starResult, setStarResult] = useState<StarEvalResponse | null>(null);

  // Custom AI Quiz Generator
  const [customTopic, setCustomTopic] = useState("");
  const [customSource, setCustomSource] = useState("");
  const [customCount, setCustomCount] = useState(5);
  const [customLoading, setCustomLoading] = useState(false);
  const [customDeck, setCustomDeck] = useState<PracticeQuestion[]>([]);
  const [customPicks, setCustomPicks] = useState<Record<string, number>>({});

  useEffect(() => {
    listCompanyPacks().then(setPacks).catch(() => {});
  }, []);

  useEffect(() => {
    listAptitudeQuestions(aptCategory)
      .then((qs) => {
        setAptQuestions(qs);
        setAptIdx(0);
        setAptPick(null);
        setAptScore(0);
        setAptTimeLeft(60);
      })
      .catch(() => {});
  }, [aptCategory]);

  // Aptitude 60s countdown
  useEffect(() => {
    if (tab !== "aptitude" || !aptTimerActive || aptPick !== null) return;
    const id = setInterval(() => {
      setAptTimeLeft((prev) => {
        if (prev <= 1) {
          setAptTimerActive(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [tab, aptTimerActive, aptPick]);

  const handleLaunchPack = async (pack: CompanyPack) => {
    setLaunchingPack(pack.id);
    try {
      const analysis = await analyzeSampleResume({ targetTrack: pack.track });
      if (analysis.resume_id && analysis.job_target_id) {
        const session = await startInterview({
          resumeId: analysis.resume_id,
          jobTargetId: analysis.job_target_id,
        });
        router.push(`/interview/${session.session_id}`);
      }
    } finally {
      setLaunchingPack(null);
    }
  };

  const handleStarEval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (starAnswer.trim().length < 15) return;
    setStarLoading(true);
    try {
      const res = await evaluateStarAnswer({
        prompt: starPrompt,
        answer: starAnswer,
        target_role: starRole,
      });
      setStarResult(res);
    } finally {
      setStarLoading(false);
    }
  };

  const handleGenerateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTopic.trim() || customSource.trim().length < 20) return;
    setCustomLoading(true);
    try {
      const qs = await generateCustomQuiz({
        topic: customTopic,
        source_text: customSource,
        count: customCount,
      });
      setCustomDeck(qs);
      setCustomPicks({});
    } finally {
      setCustomLoading(false);
    }
  };

  const activeApt = aptQuestions[aptIdx];

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Prep Lab</h1>
          <p className="text-sm text-muted-foreground">
            Company &amp; exam packs, timed aptitude drills, STAR HR evaluator, and custom quiz generator.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-lg border border-border bg-muted/50 p-1">
          {(
            [
              { id: "packs", label: "Exam & Co. Packs", icon: Briefcase },
              { id: "aptitude", label: "Timed Aptitude", icon: Timer },
              { id: "star", label: "HR STAR Lab", icon: MessageSquareText },
              { id: "custom", label: "AI Quiz Gen", icon: Sparkles },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                  tab === item.id
                    ? "bg-background text-foreground shadow-sm border border-border/80"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. COMPANY / EXAM PACKS */}
      {tab === "packs" && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {packs.map((pack) => (
            <div
              key={pack.id}
              className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-5 transition-colors hover:border-foreground/25"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="rounded bg-primary/15 px-2 py-0.5 font-medium text-primary">
                    {pack.kind}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-muted-foreground">
                    <Clock className="h-3 w-3" /> {pack.duration_minutes}m
                  </span>
                </div>

                <div>
                  <h2 className="text-sm font-semibold">{pack.name}</h2>
                  <p className="text-[11px] text-muted-foreground">
                    {pack.difficulty_label} · {pack.track}
                  </p>
                </div>

                <ul className="space-y-1 text-[11px] text-muted-foreground">
                  {pack.rounds.map((r) => (
                    <li key={r}>• {r}</li>
                  ))}
                </ul>

                <div className="flex flex-wrap gap-1">
                  {pack.focus_topics.map((t) => (
                    <span key={t} className="rounded bg-muted px-1.5 py-0.5 text-[10px]">
                      {t}
                    </span>
                  ))}
                </div>

                <p className="border-l-2 border-primary/40 pl-2.5 text-[11px] text-muted-foreground">
                  {pack.tip}
                </p>
              </div>

              <Button
                size="sm"
                className="w-full gap-1.5 text-xs"
                disabled={launchingPack === pack.id}
                onClick={() => handleLaunchPack(pack)}
              >
                {launchingPack === pack.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Zap className="h-3.5 w-3.5" />
                )}
                Launch Mock Round
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* 2. TIMED APTITUDE / LOGICAL / VERBAL */}
      {tab === "aptitude" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1.5">
              {["All", "Quantitative", "Logical", "Verbal"].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setAptCategory(cat);
                    setAptTimerActive(true);
                  }}
                  className={cn(
                    "rounded-md border px-2.5 py-1 text-xs font-medium",
                    aptCategory === cat
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-card text-muted-foreground"
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 text-xs font-mono">
              <span
                className={cn(
                  "rounded border px-2 py-0.5",
                  aptTimeLeft <= 15
                    ? "border-rose-500/40 bg-rose-500/10 text-rose-500"
                    : "border-border bg-card"
                )}
              >
                {aptTimeLeft}s
              </span>
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-[11px]"
                onClick={() => setAptTimerActive((v) => !v)}
              >
                {aptTimerActive ? "Pause" : "Start Timer"}
              </Button>
              <span>Score: {aptScore}</span>
            </div>
          </div>

          {activeApt && (
            <div className="rounded-xl border border-border bg-card p-6 space-y-5">
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>
                  {activeApt.category} · {activeApt.subject}
                </span>
                <span className="font-mono">
                  {aptIdx + 1} / {aptQuestions.length}
                </span>
              </div>

              <p className="text-base font-medium leading-relaxed">{activeApt.prompt}</p>

              <div className="grid gap-2">
                {activeApt.options.map((opt, i) => {
                  const answered = aptPick !== null;
                  const correct = i === activeApt.correct_index;
                  const picked = i === aptPick;
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={answered}
                      onClick={() => {
                        setAptPick(i);
                        setAptTimerActive(false);
                        if (i === activeApt.correct_index) setAptScore((s) => s + 1);
                      }}
                      className={cn(
                        "flex items-center justify-between rounded-lg border px-4 py-2.5 text-left text-sm transition-colors",
                        !answered && "border-border hover:border-foreground/30",
                        answered && correct && "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                        answered && picked && !correct && "border-rose-500/50 bg-rose-500/10 text-rose-700 dark:text-rose-300",
                        answered && !correct && !picked && "border-border opacity-55"
                      )}
                    >
                      <span>{opt}</span>
                      {answered && correct && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
                      {answered && picked && !correct && <XCircle className="h-4 w-4 text-rose-500" />}
                    </button>
                  );
                })}
              </div>

              {aptPick !== null && (
                <div className="flex flex-col gap-3 rounded-lg bg-muted/50 p-4 sm:flex-row sm:items-end sm:justify-between">
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    <strong className="text-foreground">Solution: </strong>
                    {activeApt.explanation}
                  </p>
                  <Button
                    size="sm"
                    className="shrink-0 gap-1.5 text-xs"
                    onClick={() => {
                      setAptIdx((i) => (i + 1) % aptQuestions.length);
                      setAptPick(null);
                      setAptTimeLeft(60);
                      setAptTimerActive(true);
                    }}
                  >
                    Next <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 3. BEHAVIORAL / HR STAR EVALUATOR */}
      {tab === "star" && (
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          <form
            onSubmit={handleStarEval}
            className="lg:col-span-6 space-y-4 rounded-xl border border-border bg-card p-5"
          >
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Pick Behavioral Prompt
              </label>
              <select
                value={starPrompt}
                onChange={(e) => setStarPrompt(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs outline-none"
              >
                {STAR_PROMPTS.map((p) => (
                  <option key={p} value={p} className="bg-card">
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <Input
              value={starRole}
              onChange={(e) => setStarRole(e.target.value)}
              placeholder="Target role (e.g. Amazon SDE-1, L&T Graduate Engineer)"
              className="h-9 text-xs"
            />

            <Textarea
              value={starAnswer}
              onChange={(e) => setStarAnswer(e.target.value)}
              placeholder="Draft your answer covering Situation, Task, Action, and measurable Result..."
              className="min-h-[180px] text-xs leading-relaxed"
            />

            <Button type="submit" disabled={starLoading || starAnswer.trim().length < 15} className="w-full gap-1.5 text-xs">
              {starLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              Evaluate STAR Structure
            </Button>
          </form>

          <div className="lg:col-span-6 rounded-xl border border-border bg-card p-5 space-y-5">
            {!starResult ? (
              <div className="py-16 text-center text-xs text-muted-foreground">
                Submit a behavioral answer on the left to get scored on **Situation**, **Task**, **Action**, and **Result**.
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <span className="text-sm font-semibold">STAR Breakdown</span>
                  <span className="font-mono text-xl font-semibold text-primary">
                    {starResult.overall_score}/100
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    { label: "Situation", val: starResult.situation_score },
                    { label: "Task", val: starResult.task_score },
                    { label: "Action", val: starResult.action_score },
                    { label: "Result", val: starResult.result_score },
                  ].map((d) => (
                    <div key={d.label} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium">{d.label}</span>
                        <span className="font-mono text-muted-foreground">{d.val}/25</span>
                      </div>
                      <Progress value={(d.val / 25) * 100} className="h-1.5" />
                    </div>
                  ))}
                </div>
                <div className="space-y-2 text-xs">
                  <p className="font-semibold text-emerald-600 dark:text-emerald-400">Strengths</p>
                  {starResult.strengths.map((s) => (
                    <p key={s}>• {s}</p>
                  ))}
                </div>
                {starResult.gaps.length > 0 && (
                  <div className="space-y-2 text-xs">
                    <p className="font-semibold text-amber-600 dark:text-amber-400">Gaps to Fill</p>
                    {starResult.gaps.map((g) => (
                      <p key={g}>• {g}</p>
                    ))}
                  </div>
                )}
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/[0.04] p-3.5 text-xs leading-relaxed">
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Rewritten STAR Answer
                  </p>
                  {starResult.improved_answer}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* 4. CUSTOM AI QUIZ & FLASHCARD GENERATOR */}
      {tab === "custom" && (
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          <form
            onSubmit={handleGenerateCustom}
            className="lg:col-span-5 space-y-4 rounded-xl border border-border bg-card p-5"
          >
            <Input
              required
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              placeholder="Topic (e.g. Thermodynamics Unit 3, SQL Joins)"
              className="h-9 text-xs"
            />
            <Textarea
              required
              value={customSource}
              onChange={(e) => setCustomSource(e.target.value)}
              placeholder="Paste your lecture notes, syllabus bullets, or article excerpt (at least 20 chars)..."
              className="min-h-[200px] text-xs leading-relaxed"
            />
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Questions</span>
              <select
                value={customCount}
                onChange={(e) => setCustomCount(Number(e.target.value))}
                className="rounded border border-input bg-background px-2 py-1 text-xs"
              >
                {[3, 5, 7, 10].map((n) => (
                  <option key={n} value={n} className="bg-card">
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" disabled={customLoading} className="w-full gap-1.5 text-xs">
              {customLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              Generate Custom Quiz
            </Button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {customDeck.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-14 text-center text-xs text-muted-foreground">
                Paste any notes or syllabus text on the left to generate an instant MCQ deck — works offline in Demo mode and with Gemini/Groq/OpenAI!
              </div>
            ) : (
              customDeck.map((q, idx) => {
                const picked = customPicks[q.id];
                const answered = picked !== undefined;
                return (
                  <div key={q.id} className="rounded-xl border border-border bg-card p-4 space-y-3">
                    <p className="text-xs font-medium leading-relaxed">
                      <span className="mr-2 font-mono text-muted-foreground">Q{idx + 1}.</span>
                      {q.prompt}
                    </p>
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {q.options.map((opt, oi) => (
                        <button
                          key={`${q.id}-${oi}`}
                          type="button"
                          disabled={answered}
                          onClick={() => setCustomPicks((p) => ({ ...p, [q.id]: oi }))}
                          className={cn(
                            "rounded-md border px-3 py-2 text-left text-xs transition-colors",
                            !answered && "border-border hover:border-foreground/30",
                            answered && oi === q.correct_index && "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                            answered && oi === picked && oi !== q.correct_index && "border-rose-500/50 bg-rose-500/10 text-rose-700 dark:text-rose-300",
                            answered && oi !== q.correct_index && oi !== picked && "opacity-55 border-border"
                          )}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                    {answered && (
                      <p className="rounded bg-muted/60 px-3 py-1.5 text-[11px] text-muted-foreground">
                        {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
