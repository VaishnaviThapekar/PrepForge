"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Flame,
  Layers,
  ListChecks,
  Loader2,
  RotateCcw,
  Sparkles,
  XCircle,
} from "lucide-react";
import { getPracticeQuestions } from "@/lib/api";
import type { PracticeQuestion } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

const TRACK_FILTERS = ["All", "Off-Campus SDE-1", "BARC/ISRO CS", "Backend Engineer"];
const MASTERED_STORAGE_KEY = "prepforge-mastered-cards";

export default function PracticeHubPage() {
  const [mode, setMode] = useState<"flashcards" | "quiz">("flashcards");
  const [track, setTrack] = useState("All");
  const [subject, setSubject] = useState("All");
  const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Flashcard state
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [mastered, setMastered] = useState<Set<string>>(new Set());

  // Quiz state
  const [quizIndex, setQuizIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(MASTERED_STORAGE_KEY);
      if (saved) setMastered(new Set(JSON.parse(saved) as string[]));
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    getPracticeQuestions({ track })
      .then((data) => {
        if (!active) return;
        setQuestions(data);
        setSubject("All");
        setCardIndex(0);
        setFlipped(false);
        setQuizIndex(0);
        setSelectedOption(null);
        setScore(0);
        setStreak(0);
        setAnsweredCount(0);
        setQuizFinished(false);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load practice bank from backend."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [track]);

  const subjects = useMemo(() => {
    const uniq = Array.from(new Set(questions.map((q) => q.subject)));
    return ["All", ...uniq];
  }, [questions]);

  const filtered = useMemo(() => {
    if (subject === "All") return questions;
    return questions.filter((q) => q.subject === subject);
  }, [questions, subject]);

  const activeCard = filtered[Math.min(cardIndex, Math.max(0, filtered.length - 1))];
  const activeQuiz = filtered[Math.min(quizIndex, Math.max(0, filtered.length - 1))];

  useEffect(() => {
    if (mode !== "flashcards") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === "Space") {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === "ArrowRight") {
        setFlipped(false);
        setCardIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
      } else if (e.key === "ArrowLeft") {
        setFlipped(false);
        setCardIndex((i) =>
          filtered.length ? (i - 1 + filtered.length) % filtered.length : 0
        );
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, filtered.length]);

  const toggleMastered = (id: string) => {
    setMastered((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        window.localStorage.setItem(
          MASTERED_STORAGE_KEY,
          JSON.stringify(Array.from(next))
        );
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleSelectOption = (optionIdx: number) => {
    if (selectedOption !== null || !activeQuiz) return;
    setSelectedOption(optionIdx);
    setAnsweredCount((c) => c + 1);
    if (optionIdx === activeQuiz.correct_index) {
      setScore((s) => s + 1);
      setStreak((st) => st + 1);
    } else {
      setStreak(0);
    }
  };

  const handleNextQuiz = () => {
    if (quizIndex + 1 >= filtered.length) {
      setQuizFinished(true);
    } else {
      setQuizIndex((i) => i + 1);
      setSelectedOption(null);
    }
  };

  const resetQuiz = () => {
    setQuizIndex(0);
    setSelectedOption(null);
    setScore(0);
    setStreak(0);
    setAnsweredCount(0);
    setQuizFinished(false);
  };

  const masteredInView = filtered.filter((q) => mastered.has(q.id)).length;
  const masteryPct = filtered.length
    ? Math.round((masteredInView / filtered.length) * 100)
    : 0;

  return (
    <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            CS Practice Hub
          </h1>
          <p className="text-sm text-muted-foreground">
            Rapid-fire flashcards &amp; timed MCQs for OS, DBMS, CN, COA, DSA, and System Design.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="inline-flex rounded-lg border border-border bg-muted/50 p-1">
          <button
            type="button"
            onClick={() => setMode("flashcards")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
              mode === "flashcards"
                ? "bg-background text-foreground shadow-sm border border-border/80"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Layers className="h-3.5 w-3.5" />
            Flashcards
          </button>
          <button
            type="button"
            onClick={() => setMode("quiz")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
              mode === "quiz"
                ? "bg-background text-foreground shadow-sm border border-border/80"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <ListChecks className="h-3.5 w-3.5" />
            Quiz Mode
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {TRACK_FILTERS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTrack(t)}
              className={cn(
                "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                track === t
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1">
          {subjects.map((subj) => (
            <button
              key={subj}
              type="button"
              onClick={() => {
                setSubject(subj);
                setCardIndex(0);
                setFlipped(false);
                resetQuiz();
              }}
              className={cn(
                "rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                subject === subj
                  ? "bg-primary/15 text-primary"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              {subj}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex min-h-[300px] items-center justify-center text-xs text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-primary" />
          Loading question bank...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-12 text-center text-xs text-muted-foreground">
          No questions match this filter combination.
        </div>
      ) : mode === "flashcards" && activeCard ? (
        <div className="space-y-5">
          {/* Mastery Progress Strip */}
          <div className="flex items-center gap-4 rounded-lg border border-border bg-card px-4 py-3">
            <span className="text-xs font-medium text-muted-foreground shrink-0">
              Deck Mastery
            </span>
            <Progress value={masteryPct} className="h-1.5 flex-1" indicatorClassName="bg-emerald-500" />
            <span className="font-mono text-xs tabular-nums">
              {masteredInView}/{filtered.length}
            </span>
          </div>

          {/* Flip Card */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => setFlipped((f) => !f)}
            onKeyDown={(e) => {
              if (e.key === "Enter") setFlipped((f) => !f);
            }}
            className="flex min-h-[300px] cursor-pointer flex-col justify-between rounded-xl border border-border bg-card p-6 sm:p-8 transition-all hover:border-foreground/25"
          >
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-2">
                <span className="rounded bg-muted px-2 py-0.5 font-medium text-foreground">
                  {activeCard.subject}
                </span>
                <span className="font-mono text-muted-foreground">
                  L{activeCard.difficulty}
                </span>
                <span className="text-muted-foreground">· {activeCard.track}</span>
              </div>
              <span className="font-mono text-muted-foreground">
                {cardIndex + 1} / {filtered.length}
              </span>
            </div>

            <div className="my-8 space-y-4">
              {!flipped ? (
                <>
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                    Question
                  </p>
                  <p className="text-lg font-medium leading-relaxed sm:text-xl">
                    {activeCard.prompt}
                  </p>
                </>
              ) : (
                <>
                  <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                    <Sparkles className="h-3 w-3" /> Key Answer
                  </p>
                  <p className="text-lg font-semibold leading-relaxed text-foreground">
                    {activeCard.answer_summary}
                  </p>
                  <p className="text-sm leading-relaxed text-muted-foreground border-l-2 border-primary/40 pl-3.5">
                    {activeCard.explanation}
                  </p>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-[11px] text-muted-foreground">
              <span>
                Click card or press <kbd className="kbd">Space</kbd> to{" "}
                {flipped ? "see question" : "reveal answer"}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleMastered(activeCard.id);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-medium transition-colors",
                  mastered.has(activeCard.id)
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"
                    : "border-border bg-background text-foreground hover:bg-accent"
                )}
              >
                <Check className="h-3 w-3" />
                {mastered.has(activeCard.id) ? "Mastered" : "Mark Mastered"}
              </button>
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center justify-between">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                setFlipped(false);
                setCardIndex((i) => (i - 1 + filtered.length) % filtered.length);
              }}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Previous
            </Button>
            <Button
              size="sm"
              className="gap-1.5"
              onClick={() => {
                setFlipped(false);
                setCardIndex((i) => (i + 1) % filtered.length);
              }}
            >
              Next
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      ) : quizFinished ? (
        <div className="rounded-xl border border-border bg-card p-10 text-center space-y-4">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
            Quiz Complete
          </p>
          <p className="text-4xl font-semibold tracking-tight tabular-nums">
            {score}
            <span className="text-xl font-normal text-muted-foreground">
              {" "}/ {filtered.length}
            </span>
          </p>
          <p className="text-sm text-muted-foreground">
            Accuracy: {Math.round((score / Math.max(1, filtered.length)) * 100)}%
          </p>
          <div className="flex justify-center gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={resetQuiz} className="gap-1.5">
              <RotateCcw className="h-3.5 w-3.5" />
              Retake Quiz
            </Button>
            <Button size="sm" onClick={() => setMode("flashcards")}>
              Review Flashcards
            </Button>
          </div>
        </div>
      ) : activeQuiz ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-xs">
            <span className="font-mono text-muted-foreground">
              Question {quizIndex + 1} / {filtered.length}
            </span>
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                <Flame className="h-3.5 w-3.5" /> Streak: {streak}
              </span>
              <span className="font-mono tabular-nums">
                Score: {score}/{answeredCount}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-6 space-y-5">
            <div className="flex items-center gap-2 text-[11px]">
              <span className="rounded bg-muted px-2 py-0.5 font-medium">
                {activeQuiz.subject}
              </span>
              <span className="font-mono text-muted-foreground">
                L{activeQuiz.difficulty}
              </span>
              <span className="text-muted-foreground">· {activeQuiz.track}</span>
            </div>

            <p className="text-base font-medium leading-relaxed sm:text-lg">
              {activeQuiz.prompt}
            </p>

            <div className="grid gap-2.5">
              {activeQuiz.options.map((opt, idx) => {
                const answered = selectedOption !== null;
                const isCorrect = idx === activeQuiz.correct_index;
                const isSelected = idx === selectedOption;
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={answered}
                    onClick={() => handleSelectOption(idx)}
                    className={cn(
                      "flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left text-sm transition-colors",
                      !answered && "border-border bg-background hover:border-foreground/30",
                      answered && isCorrect && "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                      answered && isSelected && !isCorrect && "border-rose-500/50 bg-rose-500/10 text-rose-700 dark:text-rose-300",
                      answered && !isSelected && !isCorrect && "border-border opacity-55"
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs text-muted-foreground">
                        {String.fromCharCode(65 + idx)}.
                      </span>
                      <span>{opt}</span>
                    </div>
                    {answered && isCorrect && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                    )}
                    {answered && isSelected && !isCorrect && (
                      <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                    )}
                  </button>
                );
              })}
            </div>

            {selectedOption !== null && (
              <div className="flex flex-col gap-4 rounded-lg border border-border bg-muted/40 p-4 sm:flex-row sm:items-end sm:justify-between">
                <div className="space-y-1 text-xs leading-relaxed">
                  <p className="font-semibold text-foreground">Explanation</p>
                  <p className="text-muted-foreground">{activeQuiz.explanation}</p>
                </div>
                <Button size="sm" onClick={handleNextQuiz} className="shrink-0 gap-1.5">
                  {quizIndex + 1 >= filtered.length ? "Finish Quiz" : "Next"}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
