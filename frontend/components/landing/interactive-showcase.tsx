"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  Code2,
  FileText,
  Loader2,
  Mic,
  Play,
  RotateCcw,
  Sparkles,
  Terminal,
  TrendingUp,
} from "lucide-react";
import { runSandboxCode } from "@/lib/api";
import { cn } from "@/lib/utils";
import { MatchGauge } from "@/components/resume/match-gauge";

type TabId = "resume" | "interview" | "sandbox";

const DIFF_BULLETS = [
  {
    id: 0,
    before: "Built a backend REST API project using FastAPI and PostgreSQL.",
    after:
      "Engineered a FastAPI + PostgreSQL REST service handling 1,200 req/s with composite B+ tree indexing, cutting p95 latency by 42%.",
    gain: 9,
  },
  {
    id: 1,
    before: "Added caching to speed up slow database queries.",
    after:
      "Implemented Redis caching with jittered TTLs and singleflight coalescing, eliminating cache stampedes and dropping DB reads by 68%.",
    gain: 9,
  },
];

const STREAM_DEMO_STEPS = [
  {
    level: 3,
    turn: 2,
    topic: "DBMS · Indexing",
    text: "Great point on B+ trees. For `SELECT status FROM orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`, what exact composite covering index guarantees an Index-Only Scan?",
  },
  {
    level: 4,
    turn: 3,
    topic: "OS · Virtual Memory",
    text: "Solid! Let's step up to Level 4: with a 2-level page table, 100 ns memory, 10 ns TLB lookup, and 90% hit rate, derive the Effective Memory Access Time and explain thrashing.",
  },
  {
    level: 5,
    turn: 4,
    topic: "Distributed Systems",
    text: "Sharp derivation. Under 10,000 RPS, a hot Redis key expires and crashes Postgres. Walk me through 3 concrete ways to prevent a cache stampede.",
  },
];

const DEFAULT_PY_CODE = `def two_sum(nums, target):
    seen = {}
    for i, n in enumerate(nums):
        if target - n in seen:
            return [seen[target - n], i]
        seen[n] = i
    return []

print("Result:", two_sum([2, 7, 11, 15], 9))`;

export function InteractiveShowcase() {
  const [tab, setTab] = useState<TabId>("resume");

  // Resume diff state
  const [accepted, setAccepted] = useState<Set<number>>(new Set([0]));
  const liveScore = 68 + Array.from(accepted).reduce((sum, id) => sum + DIFF_BULLETS[id].gain, 0);

  // Interview streaming simulator state
  const [streamStep, setStreamStep] = useState(0);
  const [streamText, setStreamText] = useState(STREAM_DEMO_STEPS[0].text);
  const [isStreaming, setIsStreaming] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Code sandbox state
  const [pyCode, setPyCode] = useState(DEFAULT_PY_CODE);
  const [running, setRunning] = useState(false);
  const [consoleOut, setConsoleOut] = useState<{
    text: string;
    ms: number;
    ok: boolean;
    live: boolean;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const toggleBullet = (id: number) => {
    setAccepted((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const triggerNextStream = () => {
    if (isStreaming) return;
    const nextIdx = (streamStep + 1) % STREAM_DEMO_STEPS.length;
    setStreamStep(nextIdx);
    setStreamText("");
    setIsStreaming(true);

    const words = STREAM_DEMO_STEPS[nextIdx].text.split(" ");
    let i = 0;
    timerRef.current = setInterval(() => {
      i += 1;
      setStreamText(words.slice(0, i).join(" "));
      if (i >= words.length) {
        if (timerRef.current) clearInterval(timerRef.current);
        setIsStreaming(false);
      }
    }, 32);
  };

  const handleRunPreviewCode = async () => {
    setRunning(true);
    try {
      const res = await runSandboxCode({ language: "python", code: pyCode });
      setConsoleOut({
        text: (res.stdout || res.stderr || "(no output)").trim(),
        ms: res.duration_ms,
        ok: res.exit_code === 0 && !res.timed_out,
        live: true,
      });
    } catch {
      // Graceful offline preview if visitor opens landing page before starting FastAPI
      setConsoleOut({
        text: "Result: [0, 1]  (preview output — start backend :8000 for live execution)",
        ms: 14,
        ok: true,
        live: false,
      });
    } finally {
      setRunning(false);
    }
  };

  const activeStep = STREAM_DEMO_STEPS[streamStep];

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-2xl shadow-black/10 dark:shadow-black/50">
      {/* Window Chrome + Interactive Tab Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/40 px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-border" />
          <span className="h-2.5 w-2.5 rounded-full bg-border" />
          <span className="h-2.5 w-2.5 rounded-full bg-border" />
          <span className="ml-2 hidden font-mono text-[10px] text-muted-foreground sm:inline">
            prepforge.app / workspace
          </span>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-border bg-background p-0.5">
          {(
            [
              { id: "resume", label: "Resume Diff", icon: FileText },
              { id: "interview", label: "Live Stream", icon: Mic },
              { id: "sandbox", label: "Code Runner", icon: Code2 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors",
                  active
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-3 w-3" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Body */}
      <div className="min-h-[300px] p-5 sm:p-6">
        {tab === "resume" && (
          <div className="grid gap-6 md:grid-cols-[190px_1fr] md:items-center">
            <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-background p-4">
              <MatchGauge score={liveScore} cosineSimilarity={0.612 + accepted.size * 0.08} size={136} />
              <p className="mt-2 text-[10px] text-muted-foreground">
                Click bullets to update score →
              </p>
            </div>

            <div className="space-y-3">
              {DIFF_BULLETS.map((b) => {
                const isOn = accepted.has(b.id);
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => toggleBullet(b.id)}
                    className={cn(
                      "w-full overflow-hidden rounded-lg border text-left transition-all",
                      isOn
                        ? "border-emerald-500/45 bg-emerald-500/[0.03]"
                        : "border-border hover:border-foreground/25"
                    )}
                  >
                    <div className="flex items-center justify-between border-b border-border/70 bg-muted/40 px-3 py-1.5 text-[10px]">
                      <span className="font-mono text-muted-foreground">
                        bullet_0{b.id + 1}.md
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 font-medium",
                          isOn
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-muted-foreground"
                        )}
                      >
                        {isOn ? <Check className="h-3 w-3" /> : null}
                        {isOn ? `Accepted (+${b.gain}%)` : `Click to accept (+${b.gain}%)`}
                      </span>
                    </div>
                    <div className="space-y-1 px-3 py-2.5 text-xs leading-relaxed">
                      <p className="text-muted-foreground line-through decoration-rose-500/40">
                        <span className="mr-2 font-mono text-rose-500">−</span>
                        {b.before}
                      </p>
                      <p className="font-medium text-foreground">
                        <span className="mr-2 font-mono text-emerald-500">+</span>
                        {b.after}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {tab === "interview" && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background px-4 py-2.5">
              <div className="flex items-center gap-2.5 text-xs">
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    isStreaming ? "bg-primary animate-ping" : "bg-emerald-500"
                  )}
                />
                <span className="font-semibold">AI Principal Interviewer</span>
                <span className="text-muted-foreground">
                  · {isStreaming ? "Streaming SSE..." : "Ready"}
                </span>
              </div>

              <div className="flex items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1 rounded border border-border bg-muted px-2 py-0.5 font-mono text-[10px]">
                  <TrendingUp className="h-3 w-3 text-emerald-500" />
                  Level {activeStep.level}/5
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">
                  Turn {activeStep.turn}/6
                </span>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-border bg-background p-5">
              <div className="flex items-center gap-2 text-[11px]">
                <span className="rounded bg-primary/15 px-2 py-0.5 font-medium text-primary">
                  {activeStep.topic}
                </span>
                <span className="text-muted-foreground">pgvector RAG context</span>
              </div>
              <p className="min-h-[68px] border-l-2 border-primary pl-4 text-sm leading-relaxed">
                {streamText}
                {isStreaming && (
                  <span className="ml-0.5 inline-block h-4 w-1 animate-pulse bg-primary align-middle" />
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                Real sessions stream via FastAPI `text/event-stream` with Web Speech mic + TTS readout.
              </p>
              <button
                type="button"
                onClick={triggerNextStream}
                disabled={isStreaming}
                className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {isStreaming ? "Streaming..." : "Simulate Next Question"}
              </button>
            </div>
          </div>
        )}

        {tab === "sandbox" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                <Terminal className="h-3.5 w-3.5 text-primary" />
                solution.py — editable live runner
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPyCode(DEFAULT_PY_CODE);
                    setConsoleOut(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-[11px] text-muted-foreground hover:text-foreground"
                >
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
                <button
                  type="button"
                  onClick={handleRunPreviewCode}
                  disabled={running}
                  className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1 text-[11px] font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  {running ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Play className="h-3 w-3" />
                  )}
                  Run Code
                </button>
              </div>
            </div>

            <textarea
              value={pyCode}
              onChange={(e) => setPyCode(e.target.value)}
              spellCheck={false}
              className="h-[168px] w-full resize-none rounded-lg border border-border bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-zinc-100 outline-none focus:border-primary/60"
            />

            <div className="flex items-center justify-between rounded-lg border border-border bg-zinc-950 px-4 py-2.5 font-mono text-xs">
              <span
                className={cn(
                  consoleOut
                    ? consoleOut.ok
                      ? "text-emerald-400"
                      : "text-rose-400"
                    : "text-zinc-500"
                )}
              >
                {consoleOut ? consoleOut.text : "Click Run Code to execute via /api/code/run"}
              </span>
              {consoleOut && (
                <span className="shrink-0 pl-3 text-[10px] text-zinc-400">
                  {consoleOut.ms} ms · {consoleOut.live ? "live" : "preview"}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
