"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Code2, Loader2, Play, RotateCcw, Terminal, X } from "lucide-react";
import { runSandboxCode } from "@/lib/api";
import type { CodeRunResponse } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/layout/theme-provider";
import { cn } from "@/lib/utils";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[220px] items-center justify-center bg-muted/40 text-xs text-muted-foreground">
      Loading Monaco Code Sandbox...
    </div>
  ),
});

export type CodeLanguage =
  | "python"
  | "javascript"
  | "cpp"
  | "c"
  | "java"
  | "sql"
  | "bash"
  | "r"
  | "plaintext";

export const CODE_TEMPLATES: Record<CodeLanguage, { label: string; starter: string }> = {
  python: {
    label: "Python",
    starter:
      "# Write & run your Python solution locally\ndef solve():\n    return 'Hello, PrepForge!'\n\nprint(solve())\n",
  },
  javascript: {
    label: "JS",
    starter:
      "// Write & run your JavaScript solution locally\nfunction solve() {\n  return 'Hello, PrepForge!';\n}\nconsole.log(solve());\n",
  },
  cpp: {
    label: "C++",
    starter:
      "// Write your C++ solution here (evaluated by AI on submit)\n#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    return 0;\n}\n",
  },
  c: {
    label: "C",
    starter:
      "// Embedded C / Systems solution (evaluated by AI on submit)\n#include <stdint.h>\n#include <stdio.h>\n\nint main(void) {\n    return 0;\n}\n",
  },
  java: {
    label: "Java",
    starter:
      "// Write your Java solution here (evaluated by AI on submit)\nclass Solution {\n    public void solve() {\n        \n    }\n}\n",
  },
  sql: {
    label: "SQL",
    starter:
      "-- Write your SQL query here (evaluated by AI on submit)\nSELECT *\nFROM table_name\nLIMIT 10;\n",
  },
  bash: {
    label: "Bash",
    starter:
      "# DevOps / Linux commands or YAML snippet\nkubectl get pods -A\n",
  },
  r: {
    label: "R",
    starter:
      "# Statistical / data analysis snippet\nsummary(lm(y ~ x, data = df))\n",
  },
  plaintext: {
    label: "Notes",
    starter:
      "Structured derivation, equations, circuit notes, PRD outline, or case-study breakdown:\n- Assumptions:\n- Key formula / framework:\n- Conclusion:\n",
  },
};

interface CodeSandboxProps {
  language: CodeLanguage;
  code: string;
  onLanguageChange: (lang: CodeLanguage) => void;
  onCodeChange: (value: string) => void;
  onClose?: () => void;
}

export function CodeSandbox({
  language,
  code,
  onLanguageChange,
  onCodeChange,
  onClose,
}: CodeSandboxProps) {
  const { theme } = useTheme();
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState<CodeRunResponse | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  const handleLanguageSwitch = (nextLang: CodeLanguage) => {
    const currentStarter = CODE_TEMPLATES[language].starter.trim();
    onLanguageChange(nextLang);
    setOutput(null);
    setRunError(null);
    if (!code.trim() || code.trim() === currentStarter) {
      onCodeChange(CODE_TEMPLATES[nextLang].starter);
    }
  };

  const handleRun = async () => {
    if (!code.trim() || running) return;
    setRunning(true);
    setRunError(null);
    try {
      const res = await runSandboxCode({ language, code });
      setOutput(res);
    } catch (err) {
      setRunError(
        err instanceof Error ? err.message : "Could not reach code runner API."
      );
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <Code2 className="h-3.5 w-3.5 text-primary shrink-0" />
          <select
            value={language}
            onChange={(e) => handleLanguageSwitch(e.target.value as CodeLanguage)}
            className="h-7 rounded-md border border-border bg-background px-2 text-[11px] font-medium outline-none focus:border-primary"
            aria-label="Sandbox language or notes mode"
          >
            {(Object.keys(CODE_TEMPLATES) as CodeLanguage[]).map((lang) => (
              <option key={lang} value={lang} className="bg-card text-foreground">
                {CODE_TEMPLATES[lang].label}
              </option>
            ))}
          </select>
          <span className="hidden truncate text-[10px] text-muted-foreground sm:inline">
            {language === "python" || language === "javascript"
              ? "Live runnable"
              : "Notes / AI-evaluated"}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="sm"
            onClick={handleRun}
            disabled={running || !code.trim()}
            className="h-7 gap-1 px-2.5 text-[11px]"
            title="Run Python code locally (5s timeout)"
          >
            {running ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Play className="h-3 w-3" />
            )}
            Run
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => {
              onCodeChange("");
              setOutput(null);
              setRunError(null);
            }}
            title="Clear editor"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
          {onClose && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={onClose}
              title="Hide sandbox"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Editor */}
      <div className="flex-1 min-h-[210px]">
        <MonacoEditor
          height="100%"
          language={language}
          value={code}
          theme={theme === "dark" ? "vs-dark" : "light"}
          onChange={(val) => onCodeChange(val ?? "")}
          options={{
            minimap: { enabled: false },
            fontSize: 13,
            fontFamily: "var(--font-jetbrains-mono), ui-monospace, monospace",
            lineNumbers: "on",
            roundedSelection: true,
            scrollBeyondLastLine: false,
            automaticLayout: true,
            padding: { top: 12, bottom: 12 },
            tabSize: language === "python" ? 4 : 2,
          }}
        />
      </div>

      {/* Output Console Drawer */}
      {(output || runError) && (
        <div className="border-t border-border bg-zinc-950 text-zinc-100">
          <div className="flex items-center justify-between border-b border-zinc-800 px-3 py-1.5 text-[10px]">
            <span className="inline-flex items-center gap-1.5 font-mono uppercase tracking-wider text-zinc-400">
              <Terminal className="h-3 w-3" />
              Output
            </span>
            <div className="flex items-center gap-2 font-mono">
              {output && (
                <>
                  <span className="text-zinc-400">{output.duration_ms} ms</span>
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 text-[9px] font-semibold",
                      output.timed_out || output.exit_code !== 0
                        ? "bg-rose-500/20 text-rose-300"
                        : output.supported
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-amber-500/20 text-amber-300"
                    )}
                  >
                    {output.timed_out
                      ? "TIMEOUT"
                      : !output.supported
                      ? "INFO"
                      : output.exit_code === 0
                      ? "OK"
                      : `EXIT ${output.exit_code}`}
                  </span>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setOutput(null);
                  setRunError(null);
                }}
                className="text-zinc-500 hover:text-zinc-200"
                aria-label="Close console"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>

          <pre className="max-h-[140px] overflow-auto px-3 py-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap">
            {runError ? (
              <span className="text-rose-400">{runError}</span>
            ) : (
              <>
                {output?.stdout && <span>{output.stdout}</span>}
                {output?.stderr && (
                  <span className={output.supported ? "text-rose-300" : "text-amber-300"}>
                    {output.stdout ? "\n" : ""}
                    {output.stderr}
                  </span>
                )}
                {!output?.stdout && !output?.stderr && (
                  <span className="text-zinc-500">(no output)</span>
                )}
              </>
            )}
          </pre>
        </div>
      )}

      <div className="border-t border-border bg-muted/30 px-3 py-1.5 text-[10px] text-muted-foreground">
        {language === "python" || language === "javascript"
          ? `Click Run to execute ${CODE_TEMPLATES[language].label} locally. Non-empty content attaches on submit.`
          : `${CODE_TEMPLATES[language].label} snippets, equations, or structured notes are reviewed by the AI interviewer on submit.`}
      </div>
    </div>
  );
}
