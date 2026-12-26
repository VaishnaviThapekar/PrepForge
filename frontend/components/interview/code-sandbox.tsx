"use client";

import dynamic from "next/dynamic";
import { Code2, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/layout/theme-provider";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[220px] items-center justify-center bg-muted/40 text-xs text-muted-foreground">
      Loading Monaco Code Sandbox...
    </div>
  ),
});

export type CodeLanguage = "python" | "cpp" | "java" | "sql";

export const CODE_TEMPLATES: Record<CodeLanguage, { label: string; starter: string }> = {
  python: {
    label: "Python",
    starter: "# Write your Python solution or pseudocode here\ndef solve():\n    pass\n",
  },
  cpp: {
    label: "C++",
    starter: "// Write your C++ solution here\n#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    return 0;\n}\n",
  },
  java: {
    label: "Java",
    starter: "// Write your Java solution here\nclass Solution {\n    public void solve() {\n        \n    }\n}\n",
  },
  sql: {
    label: "SQL",
    starter: "-- Write your SQL query here\nSELECT *\nFROM table_name\nLIMIT 10;\n",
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

  const handleLanguageSwitch = (nextLang: CodeLanguage) => {
    const currentStarter = CODE_TEMPLATES[language].starter.trim();
    onLanguageChange(nextLang);
    // Replace only if user hasn't edited away from the default template
    if (!code.trim() || code.trim() === currentStarter) {
      onCodeChange(CODE_TEMPLATES[nextLang].starter);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-2">
        <div className="flex items-center gap-2">
          <Code2 className="h-4 w-4 text-primary" />
          <span className="text-xs font-semibold">Code Sandbox</span>
          <div className="ml-1 flex items-center gap-1 rounded-lg border border-border bg-background p-0.5">
            {(Object.keys(CODE_TEMPLATES) as CodeLanguage[]).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => handleLanguageSwitch(lang)}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  language === lang
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {CODE_TEMPLATES[lang].label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => onCodeChange("")}
            title="Clear code"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear
          </Button>
          {onClose && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={onClose}
              title="Collapse sandbox"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-[260px]">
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

      <div className="border-t border-border bg-muted/30 px-3 py-1.5 text-[11px] text-muted-foreground">
        Non-empty code is attached automatically with your next submitted answer.
      </div>
    </div>
  );
}
