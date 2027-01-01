"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowUp,
  Award,
  Code2,
  Loader2,
  Mic,
  PanelRightClose,
  PanelRightOpen,
  PenTool,
  Square,
  TrendingDown,
  TrendingUp,
  Volume2,
  VolumeX,
} from "lucide-react";
import { getInterviewSession, streamInterviewTurn } from "@/lib/api";
import type { InterviewMessage, TurnEvaluation } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  InterviewerAvatar,
  type InterviewerStatus,
} from "@/components/interview/interviewer-avatar";
import {
  CODE_TEMPLATES,
  CodeSandbox,
  type CodeLanguage,
} from "@/components/interview/code-sandbox";
import { VoiceInputButton } from "@/components/interview/voice-input-button";
import { useSpeechSynthesis } from "@/components/interview/use-speech-synthesis";
import { WhiteboardCanvas } from "@/components/interview/whiteboard-canvas";

function renderFormattedText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[0.82em]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export default function InterviewRoomPage() {
  const params = useParams<{ sessionId: string }>();
  const router = useRouter();
  const sessionId = params?.sessionId;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [jobTitle, setJobTitle] = useState("Mock Technical Interview");
  const [targetTrack, setTargetTrack] = useState("Off-Campus SDE-1");
  const [status, setStatus] = useState<"active" | "completed">("active");
  const [interviewerStatus, setInterviewerStatus] =
    useState<InterviewerStatus>("listening");
  const [difficulty, setDifficulty] = useState(3);
  const [currentTurn, setCurrentTurn] = useState(1);
  const [maxTurns, setMaxTurns] = useState(6);
  const [messages, setMessages] = useState<InterviewMessage[]>([]);

  const [answer, setAnswer] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showSandbox, setShowSandbox] = useState(false);
  const [sidePanel, setSidePanel] = useState<"code" | "whiteboard">("code");
  const [handsFree, setHandsFree] = useState(false);
  const [codeLanguage, setCodeLanguage] = useState<CodeLanguage>("python");
  const [codeSnippet, setCodeSnippet] = useState(CODE_TEMPLATES.python.starter);
  const [voiceActive, setVoiceActive] = useState(false);
  const [streamingDraft, setStreamingDraft] = useState("");
  const [streamingTopic, setStreamingTopic] = useState<string | undefined>();
  const [streamingTurn, setStreamingTurn] = useState<number>(1);
  const [autoSpeak, setAutoSpeak] = useState(false);

  const tts = useSpeechSynthesis();
  const endRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const loadSession = useCallback(async () => {
    if (!sessionId) return;
    try {
      const data = await getInterviewSession(sessionId);
      setJobTitle(data.job_title);
      setTargetTrack(data.target_track);
      setStatus(data.status);
      setDifficulty(data.current_difficulty);
      setCurrentTurn(data.current_turn);
      setMaxTurns(data.max_turns);
      setMessages(data.messages);
      setInterviewerStatus(
        data.status === "completed" ? "completed" : "listening"
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load interview session."
      );
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    loadSession();
    return () => {
      abortRef.current?.abort();
    };
  }, [loadSession]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingDraft, interviewerStatus]);

  const handleVoiceTranscript = useCallback((text: string) => {
    setAnswer((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
  }, []);

  const handleVoiceError = useCallback((msg: string) => {
    setError(msg);
  }, []);

  const handleSubmitTurn = async () => {
    if (!sessionId || submitting || status === "completed") return;
    const trimmedAnswer = answer.trim();
    const isCodeModified =
      showSandbox &&
      codeSnippet.trim().length > 0 &&
      codeSnippet.trim() !== CODE_TEMPLATES[codeLanguage].starter.trim();

    if (!trimmedAnswer) {
      setError("Type or dictate your answer before submitting.");
      return;
    }

    setError(null);
    setSubmitting(true);
    setInterviewerStatus("thinking");
    setStreamingDraft("");

    const submittedTurn = currentTurn;
    const submittedCode = isCodeModified ? codeSnippet : undefined;
    const submittedLang = isCodeModified ? codeLanguage : undefined;

    const tempUserId = `user-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      {
        id: tempUserId,
        role: "user",
        content: trimmedAnswer,
        code_snippet: submittedCode ?? null,
        code_language: submittedLang ?? null,
        turn_number: submittedTurn,
        difficulty_level: difficulty,
        created_at: new Date().toISOString(),
      },
    ]);
    setAnswer("");

    let assembledAssistantText = "";
    let latestDiff = difficulty;
    let latestTurn = submittedTurn;
    let latestTopic: string | undefined;
    let streamCompleted = false;

    abortRef.current = new AbortController();

    try {
      await streamInterviewTurn(
        sessionId,
        {
          answer: trimmedAnswer,
          codeSnippet: submittedCode,
          codeLanguage: submittedLang,
        },
        {
          onEvaluation: (evt) => {
            latestDiff = evt.current_difficulty;
            latestTurn = evt.current_turn;
            setDifficulty(evt.current_difficulty);
            setCurrentTurn(evt.current_turn);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempUserId ? { ...m, evaluation: evt.evaluation } : m
              )
            );
          },
          onMeta: (evt) => {
            latestTopic = evt.topic;
            setStreamingTopic(evt.topic);
            setStreamingTurn(evt.turn_number);
            setInterviewerStatus("speaking");
          },
          onToken: (token) => {
            setInterviewerStatus("speaking");
            assembledAssistantText += token;
            setStreamingDraft(assembledAssistantText);
          },
          onScorecard: () => {
            streamCompleted = true;
            setStatus("completed");
          },
          onDone: (evt) => {
            const finalContent = assembledAssistantText.trim();
            const msgId = evt.message_id || `assistant-${Date.now()}`;
            if (finalContent) {
              setMessages((prev) => [
                ...prev,
                {
                  id: msgId,
                  role: "assistant",
                  content: finalContent,
                  turn_number: evt.current_turn || latestTurn,
                  difficulty_level: evt.current_difficulty || latestDiff,
                  topic: evt.topic || latestTopic || null,
                  created_at: new Date().toISOString(),
                },
              ]);
              if (autoSpeak && tts.supported) {
                tts.speak(finalContent, msgId);
              }
            }
            setStreamingDraft("");
            setStreamingTopic(undefined);
            setDifficulty(evt.current_difficulty);
            setCurrentTurn(evt.current_turn);

            if (evt.status === "completed") {
              streamCompleted = true;
              setStatus("completed");
              setInterviewerStatus("completed");
            } else {
              setStatus("active");
              setInterviewerStatus("listening");
            }
          },
          onError: (msg) => {
            setError(msg);
            setInterviewerStatus("listening");
          },
        },
        abortRef.current.signal
      );

      if (isCodeModified) {
        setCodeSnippet(CODE_TEMPLATES[codeLanguage].starter);
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setError(
          err instanceof Error ? err.message : "Streaming turn request failed."
        );
      }
      setStreamingDraft("");
      setInterviewerStatus(streamCompleted ? "completed" : "listening");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center text-xs text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-primary" />
        Loading interview workspace...
      </div>
    );
  }

  return (
    <div className="mx-auto flex h-screen max-w-6xl flex-col gap-3 px-4 py-4 sm:px-6">
      {/* Slim Workspace Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Overview
          </Link>
          <span className="text-border">/</span>
          <span className="truncate text-xs font-semibold">{jobTitle}</span>
        </div>

        <div className="flex items-center gap-2">
          {tts.supported && (
            <Button
              type="button"
              variant={autoSpeak ? "secondary" : "outline"}
              size="sm"
              onClick={() => {
                if (autoSpeak) tts.stop();
                setAutoSpeak((prev) => !prev);
              }}
              className="h-8 gap-1.5 text-xs"
              title="Toggle AI interviewer voice readout (Web Speech Synthesis)"
            >
              {autoSpeak ? (
                <Volume2 className="h-3.5 w-3.5 text-primary" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-muted-foreground" />
              )}
              <span className="hidden sm:inline">
                {autoSpeak ? "Voice On" : "Voice Off"}
              </span>
            </Button>
          )}

          <Button
            type="button"
            variant={handsFree ? "secondary" : "outline"}
            size="sm"
            onClick={() => {
              const next = !handsFree;
              setHandsFree(next);
              if (next) setAutoSpeak(true);
              else tts.stop();
            }}
            className={cn("h-8 gap-1.5 text-xs", handsFree && "border-emerald-500/40 text-emerald-600 dark:text-emerald-400")}
            title="Hands-Free Voice-to-Voice mode (auto-speaks AI responses)"
          >
            <Mic className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{handsFree ? "Hands-Free On" : "Hands-Free"}</span>
          </Button>

          <Button
            type="button"
            variant={showSandbox && sidePanel === "whiteboard" ? "secondary" : "outline"}
            size="sm"
            onClick={() => {
              if (showSandbox && sidePanel === "whiteboard") {
                setShowSandbox(false);
              } else {
                setSidePanel("whiteboard");
                setShowSandbox(true);
              }
            }}
            className="h-8 gap-1.5 text-xs"
            title="Toggle sketching Whiteboard (circuits, diagrams, FBDs, wireframes)"
          >
            <PenTool className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Board</span>
          </Button>

          <Button
            type="button"
            variant={showSandbox && sidePanel === "code" ? "secondary" : "outline"}
            size="sm"
            onClick={() => {
              if (showSandbox && sidePanel === "code") {
                setShowSandbox(false);
              } else {
                setSidePanel("code");
                setShowSandbox(true);
              }
            }}
            className="h-8 gap-1.5 text-xs"
          >
            {showSandbox && sidePanel === "code" ? (
              <PanelRightClose className="h-3.5 w-3.5" />
            ) : (
              <PanelRightOpen className="h-3.5 w-3.5" />
            )}
            <Code2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sandbox</span>
          </Button>

          {status === "completed" && sessionId && (
            <Button
              size="sm"
              onClick={() => router.push(`/scorecard/${sessionId}`)}
              className="h-8 gap-1.5 text-xs"
            >
              <Award className="h-3.5 w-3.5" />
              Scorecard
            </Button>
          )}
        </div>
      </div>

      {/* Status Rail */}
      <InterviewerAvatar
        status={voiceActive && !submitting ? "listening" : interviewerStatus}
        difficulty={difficulty}
        currentTurn={currentTurn}
        maxTurns={maxTurns}
        targetTrack={targetTrack}
      />

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="flex-1">{error}</span>
          <button
            type="button"
            className="underline"
            onClick={() => setError(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Split Workspace */}
      <div
        className={cn(
          "grid flex-1 min-h-0 gap-3",
          showSandbox ? "lg:grid-cols-[1.1fr_0.9fr]" : "grid-cols-1"
        )}
      >
        {/* Transcript Column */}
        <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex-1 space-y-6 overflow-y-auto px-5 py-6 sm:px-7">
            {messages.map((msg) => {
              const isAssistant = msg.role === "assistant";
              const evalData: TurnEvaluation | null | undefined = msg.evaluation;

              return (
                <div
                  key={msg.id}
                  className={cn(
                    "space-y-2",
                    !isAssistant && "pl-6 sm:pl-14"
                  )}
                >
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        isAssistant ? "bg-primary" : "bg-foreground/60"
                      )}
                    />
                    <span className="font-semibold">
                      {isAssistant ? "Interviewer" : "You"}
                    </span>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      T{msg.turn_number}
                    </span>
                    {msg.topic && isAssistant && (
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        {msg.topic}
                      </span>
                    )}
                    {isAssistant && tts.supported && (
                      <button
                        type="button"
                        onClick={() => {
                          if (tts.speaking && tts.speakingId === msg.id) {
                            tts.stop();
                          } else {
                            tts.speak(msg.content, msg.id);
                          }
                        }}
                        className="ml-auto inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                        title={
                          tts.speaking && tts.speakingId === msg.id
                            ? "Stop speaking"
                            : "Read question aloud"
                        }
                      >
                        {tts.speaking && tts.speakingId === msg.id ? (
                          <>
                            <Square className="h-2.5 w-2.5 fill-current text-primary" />
                            Stop
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3 w-3" />
                            Speak
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  <div
                    className={cn(
                      "text-[14px] leading-relaxed whitespace-pre-wrap",
                      isAssistant
                        ? "border-l-2 border-primary/40 pl-4 text-foreground"
                        : "rounded-lg border border-border bg-muted/50 px-4 py-3 text-foreground"
                    )}
                  >
                    {isAssistant ? renderFormattedText(msg.content) : msg.content}
                  </div>

                  {msg.code_snippet && (
                    <div className="overflow-hidden rounded-lg border border-border bg-zinc-950 text-zinc-100">
                      <div className="border-b border-zinc-800 px-3 py-1 font-mono text-[10px] uppercase text-zinc-400">
                        {msg.code_language || "code"}
                      </div>
                      <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed">
                        <code>{msg.code_snippet}</code>
                      </pre>
                    </div>
                  )}

                  {evalData && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                      <span
                        className={cn(
                          "rounded border px-2 py-0.5 font-mono text-[10px] font-medium",
                          evalData.score >= 8
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : evalData.score >= 5
                            ? "border-border bg-muted text-foreground"
                            : "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                        )}
                      >
                        {evalData.score}/10
                      </span>
                      <span className="text-muted-foreground">
                        {evalData.technical_depth}
                      </span>
                      {evalData.difficulty_adjustment === 1 && (
                        <span className="inline-flex items-center gap-0.5 font-medium text-emerald-600 dark:text-emerald-400">
                          <TrendingUp className="h-3 w-3" /> +1
                        </span>
                      )}
                      {evalData.difficulty_adjustment === -1 && (
                        <span className="inline-flex items-center gap-0.5 font-medium text-amber-600 dark:text-amber-400">
                          <TrendingDown className="h-3 w-3" /> -1
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {interviewerStatus === "thinking" && !streamingDraft && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                Grading response &amp; calibrating next question...
              </div>
            )}

            {streamingDraft && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary animate-ping" />
                  <span className="font-semibold">Interviewer</span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    T{streamingTurn}
                  </span>
                  {streamingTopic && (
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      {streamingTopic}
                    </span>
                  )}
                </div>
                <div className="border-l-2 border-primary pl-4 text-[14px] leading-relaxed whitespace-pre-wrap">
                  {renderFormattedText(streamingDraft)}
                  <span className="ml-0.5 inline-block h-4 w-1 animate-pulse bg-primary align-middle" />
                </div>
              </div>
            )}

            <div ref={endRef} />
          </div>

          {/* Composer */}
          {status === "completed" ? (
            <div className="flex flex-col items-start justify-between gap-3 border-t border-border bg-muted/40 px-5 py-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-semibold">Session Completed</p>
                <p className="text-xs text-muted-foreground">
                  Review your category breakdown, model answers, and study topics.
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => router.push(`/scorecard/${sessionId}`)}
                className="gap-1.5"
              >
                <Award className="h-3.5 w-3.5" />
                Open Scorecard
              </Button>
            </div>
          ) : (
            <div className="border-t border-border bg-background/60 p-3 sm:p-4">
              {voiceActive && (
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-rose-500">
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-ping" />
                  Listening via Web Speech API...
                </p>
              )}

              <div className="flex items-end gap-2 rounded-lg border border-border bg-card p-2 focus-within:border-foreground/30">
                <VoiceInputButton
                  disabled={submitting}
                  onTranscript={handleVoiceTranscript}
                  onListeningChange={setVoiceActive}
                  onError={handleVoiceError}
                />
                <Textarea
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                      e.preventDefault();
                      handleSubmitTurn();
                    }
                  }}
                  placeholder="Write your explanation or use the mic..."
                  className="min-h-[44px] max-h-[140px] flex-1 resize-none border-0 bg-transparent p-1.5 text-sm shadow-none focus-visible:ring-0"
                  disabled={submitting}
                />
                <Button
                  type="button"
                  size="icon"
                  onClick={handleSubmitTurn}
                  disabled={submitting || !answer.trim()}
                  className="h-9 w-9 shrink-0 rounded-md"
                  aria-label="Submit answer"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowUp className="h-4 w-4" />
                  )}
                </Button>
              </div>
              <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
                <span>
                  {showSandbox
                    ? `${CODE_TEMPLATES[codeLanguage].label} snippet attached if edited`
                    : "Toggle Sandbox for Python, C++, Java, or SQL"}
                </span>
                <span className="hidden sm:inline">
                  Send with <kbd className="kbd">Ctrl</kbd>{" "}
                  <kbd className="kbd">↵</kbd>
                </span>
              </div>
            </div>
          )}
        </div>

        {showSandbox && (
          <div className="min-h-[340px] lg:min-h-0">
            {sidePanel === "whiteboard" ? (
              <WhiteboardCanvas onClose={() => setShowSandbox(false)} />
            ) : (
              <CodeSandbox
                language={codeLanguage}
                code={codeSnippet}
                onLanguageChange={setCodeLanguage}
                onCodeChange={setCodeSnippet}
                onClose={() => setShowSandbox(false)}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
