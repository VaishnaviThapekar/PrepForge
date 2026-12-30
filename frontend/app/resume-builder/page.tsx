"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Download,
  Loader2,
  Plus,
  Printer,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  exportResumePdf,
  getResumeAnalysis,
  listResumeAnalyses,
} from "@/lib/api";
import type {
  BulletRewrite,
  ResumeAnalysisSummary,
  ResumeBuilderPayload,
  ResumeTemplate,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { VersionHistory } from "@/components/resume/version-history";

const DRAFT_STORAGE_KEY = "prepforge-ats-resume-draft-v1";

const DEFAULT_DRAFT: ResumeBuilderPayload = {
  full_name: "Aarav Sharma",
  headline: "Computer Science Undergraduate | SDE-1 & Backend Engineer",
  email: "aarav.sharma@email.com",
  phone: "+91 98765 43210",
  location: "Pune, India",
  github: "github.com/aaravsharma",
  linkedin: "linkedin.com/in/aaravsharma",
  portfolio: "",
  summary:
    "Final-year Computer Science student focused on scalable backend APIs, PostgreSQL indexing, and core CS fundamentals (OS, DBMS, CN). Passionate about measurable performance and clean distributed systems.",
  skills: [
    "Python",
    "C++",
    "TypeScript",
    "FastAPI",
    "Next.js",
    "PostgreSQL",
    "Redis",
    "Docker",
    "Git",
    "Data Structures & Algorithms",
  ],
  experience: [
    {
      role: "Software Engineering Intern",
      company: "Acme Labs",
      duration: "May 2025 – Jul 2025",
      highlights: [
        "Engineered REST API endpoints in FastAPI serving 50k+ daily requests with automated pytest coverage.",
        "Optimized PostgreSQL reporting queries using composite B+ tree indexes, reducing p95 latency by 38%.",
      ],
    },
  ],
  projects: [
    {
      name: "PrepForge AI",
      tech_stack: ["Next.js 15", "FastAPI", "PostgreSQL", "pgvector"],
      summary: "AI-powered technical interview & resume tailoring platform.",
      highlights: [
        "Built semantic resume-to-JD matching using 1536-dim cosine similarity and diff-style XYZ bullet tailoring.",
        "Implemented adaptive 6-turn interview streaming over SSE with Web Speech API voice I/O and a Monaco sandbox.",
      ],
    },
    {
      name: "MiniKV Store",
      tech_stack: ["C++", "Multithreading", "TCP"],
      summary: "In-memory concurrent key-value cache engine.",
      highlights: [
        "Implemented O(1) LRU eviction using a hash map and doubly linked list with fine-grained mutex locking.",
      ],
    },
  ],
  education: [
    {
      institution: "Institute of Technology",
      degree: "B.Tech in Computer Science & Engineering",
      graduation_year: "2026",
      grade: "CGPA: 8.7 / 10",
    },
  ],
  certifications: [
    "Solved 450+ DSA problems across LeetCode & Codeforces",
    "Shortlisted finalist in National Smart Engineering Hackathon",
  ],
  template: "classic",
};

const ACTION_VERBS = [
  "built",
  "engineered",
  "designed",
  "implemented",
  "optimized",
  "reduced",
  "improved",
  "developed",
  "architected",
  "automated",
  "scaled",
  "delivered",
  "created",
  "launched",
  "migrated",
];

type EditorTab = "profile" | "skills" | "experience" | "projects" | "education" | "tailored";

function hydrateFromAnalysis(
  analysis: ResumeAnalysisSummary,
  prev: ResumeBuilderPayload
): ResumeBuilderPayload {
  const parsed = analysis.parsed_resume;
  const acceptedIdx = new Set(analysis.accepted_bullet_indices || []);
  const acceptedTexts = (analysis.rewritten_bullets || [])
    .filter((_, idx) => acceptedIdx.has(idx))
    .map((b) => b.improved);

  const mergedSkills = Array.from(
    new Set([...(parsed?.skills || []), ...prev.skills])
  ).slice(0, 24);

  const projects =
    parsed?.projects && parsed.projects.length > 0
      ? parsed.projects.map((p, idx) => ({
          name: p.name || `Project ${idx + 1}`,
          tech_stack: p.tech_stack || [],
          summary: p.summary || "",
          highlights:
            idx === 0 && acceptedTexts.length > 0
              ? [...acceptedTexts.slice(0, 2), ...(p.highlights || [])].slice(0, 4)
              : p.highlights || [],
        }))
      : prev.projects;

  const experience =
    parsed?.experience && parsed.experience.length > 0
      ? parsed.experience.map((e) => ({
          role: e.role || "Role",
          company: e.company || "Company",
          duration: e.duration || "",
          highlights: e.highlights || [],
        }))
      : prev.experience;

  const education =
    parsed?.education && parsed.education.length > 0
      ? parsed.education.map((ed) => ({
          institution: ed.institution || "University",
          degree: ed.degree || "B.Tech CS",
          graduation_year: ed.graduation_year || "",
          grade: ed.grade || "",
        }))
      : prev.education;

  return {
    ...prev,
    headline: analysis.job_title
      ? `${analysis.job_title} | ${analysis.target_track}`
      : prev.headline,
    skills: mergedSkills,
    experience,
    projects,
    education,
  };
}

function ResumeBuilderContent() {
  const searchParams = useSearchParams();
  const analysisIdParam = searchParams.get("analysisId");

  const [draft, setDraft] = useState<ResumeBuilderPayload>(DEFAULT_DRAFT);
  const [tab, setTab] = useState<EditorTab>("profile");
  const [analyses, setAnalyses] = useState<ResumeAnalysisSummary[]>([]);
  const [activeAnalysis, setActiveAnalysis] = useState<ResumeAnalysisSummary | null>(null);
  const [newSkill, setNewSkill] = useState("");
  const [newCert, setNewCert] = useState("");
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  };

  // Load saved local draft once
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as ResumeBuilderPayload;
        if (parsed && typeof parsed.full_name === "string") {
          setDraft(parsed);
        }
      }
    } catch {
      // Ignore storage failures
    } finally {
      setHydrated(true);
    }
  }, []);

  // Auto-save draft changes
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Ignore storage failures
    }
  }, [draft, hydrated]);

  // Fetch saved analyses + optionally hydrate from ?analysisId=...
  useEffect(() => {
    let active = true;
    async function load() {
      const list = await listResumeAnalyses(10).catch(() => []);
      if (!active) return;
      setAnalyses(list);

      if (analysisIdParam) {
        try {
          const single = await getResumeAnalysis(analysisIdParam);
          if (!active) return;
          setActiveAnalysis(single);
          setDraft((prev) => hydrateFromAnalysis(single, prev));
          setTab("tailored");
          showToast("Loaded analysis & accepted bullets");
        } catch {
          // Non-fatal if analysis ID no longer exists
        }
      } else if (list.length > 0) {
        setActiveAnalysis(list[0]);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [analysisIdParam]);

  const handleLoadAnalysis = (analysis: ResumeAnalysisSummary) => {
    setActiveAnalysis(analysis);
    setDraft((prev) => hydrateFromAnalysis(analysis, prev));
    showToast(`Imported from ${analysis.filename}`);
  };

  const handleApplyBulletToProject = (bullet: BulletRewrite) => {
    setDraft((prev) => {
      if (prev.projects.length === 0) {
        return {
          ...prev,
          projects: [
            {
              name: "Featured Project",
              tech_stack: [],
              summary: "",
              highlights: [bullet.improved],
            },
          ],
        };
      }
      const projects = [...prev.projects];
      const existing = projects[0].highlights;
      if (existing.includes(bullet.improved)) return prev;
      projects[0] = {
        ...projects[0],
        highlights: [bullet.improved, ...existing],
      };
      return { ...prev, projects };
    });
    showToast("Bullet added to top project");
  };

  const handleApplyBulletToExperience = (bullet: BulletRewrite) => {
    setDraft((prev) => {
      if (prev.experience.length === 0) {
        return {
          ...prev,
          experience: [
            {
              role: "Software Engineer",
              company: "Organization",
              duration: "2025",
              highlights: [bullet.improved],
            },
          ],
        };
      }
      const experience = [...prev.experience];
      const existing = experience[0].highlights;
      if (existing.includes(bullet.improved)) return prev;
      experience[0] = {
        ...experience[0],
        highlights: [bullet.improved, ...existing],
      };
      return { ...prev, experience };
    });
    showToast("Bullet added to top experience");
  };

  const handleDownloadPdf = async () => {
    setError(null);
    setExporting(true);
    try {
      const blob = await exportResumePdf(draft);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const safeName =
        draft.full_name.trim().replace(/[^a-zA-Z0-9_-]+/g, "_") || "resume";
      a.href = url;
      a.download = `${safeName}_ATS.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("ATS PDF downloaded!");
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} — you can still click Print / Save PDF.`
          : "Backend PDF export failed — use Print / Save PDF."
      );
    } finally {
      setExporting(false);
    }
  };

  // Live ATS Readiness Score calculation
  const atsStats = useMemo(() => {
    const allBullets = [
      ...draft.experience.flatMap((e) => e.highlights),
      ...draft.projects.flatMap((p) => p.highlights),
    ].filter((b) => b.trim().length > 0);

    const quantifiedCount = allBullets.filter((b) => /\d/.test(b)).length;
    const actionVerbCount = allBullets.filter((b) =>
      ACTION_VERBS.some((v) => b.trim().toLowerCase().startsWith(v))
    ).length;

    const fullText = JSON.stringify(draft);
    const wordCount = fullText.split(/\s+/).filter(Boolean).length;

    const hasContact = Boolean(draft.email.trim() && draft.full_name.trim());
    const hasEnoughSkills = draft.skills.length >= 6;
    const hasBullets = allBullets.length >= 3;
    const hasMetrics = quantifiedCount >= Math.max(1, Math.floor(allBullets.length / 2));
    const singlePageSweetSpot = wordCount >= 180 && wordCount <= 650;

    const checks = [
      { label: "Contact header complete", pass: hasContact },
      { label: `${draft.skills.length} technical skills`, pass: hasEnoughSkills },
      { label: `${allBullets.length} impact bullets`, pass: hasBullets },
      { label: `${quantifiedCount}/${allBullets.length} quantified`, pass: hasMetrics },
      {
        label: `${actionVerbCount}/${allBullets.length} action verbs`,
        pass: actionVerbCount >= Math.max(1, Math.floor(allBullets.length / 2)),
      },
      { label: `~${wordCount} words (1-page fit)`, pass: singlePageSweetSpot },
    ];
    const score = Math.round(
      (checks.filter((c) => c.pass).length / checks.length) * 100
    );
    return { checks, score, wordCount };
  }, [draft]);

  const missingFromActive = useMemo(() => {
    if (!activeAnalysis) return [];
    const lowerSkills = new Set(draft.skills.map((s) => s.toLowerCase()));
    return (activeAnalysis.missing_keywords || []).filter(
      (kw) => !lowerSkills.has(kw.toLowerCase())
    );
  }, [activeAnalysis, draft.skills]);

  const isModern = draft.template === "modern";
  const isCompact = draft.template === "compact";

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-5">
      {/* Top Toolbar */}
      <div className="no-print flex flex-col gap-4 border-b border-border pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            ATS Resume Builder
          </h1>
          <p className="text-xs text-muted-foreground sm:text-sm">
            Apply accepted Resume Studio bullets, fill missing JD keywords, and export a single-column ATS-safe PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Template Switcher */}
          <div className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5">
            {(
              [
                { id: "classic", label: "Classic" },
                { id: "modern", label: "Modern" },
                { id: "compact", label: "Compact" },
              ] as { id: ResumeTemplate; label: string }[]
            ).map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setDraft((p) => ({ ...p, template: tpl.id }))}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                  draft.template === tpl.id
                    ? "bg-background text-foreground shadow-sm border border-border/80"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {tpl.label}
              </button>
            ))}
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="h-9 gap-1.5 text-xs"
          >
            <Printer className="h-3.5 w-3.5" />
            Print PDF
          </Button>
          <Button
            size="sm"
            onClick={handleDownloadPdf}
            disabled={exporting}
            className="h-9 gap-1.5 text-xs"
          >
            {exporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Download ATS PDF
          </Button>
        </div>
      </div>

      {error && (
        <div className="no-print flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {toast && (
        <div className="no-print fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-card px-3.5 py-2 text-xs font-medium shadow-xl">
          <Check className="h-3.5 w-3.5 text-emerald-500" />
          {toast}
        </div>
      )}

      {/* Split Builder: Left Editor | Right Live A4 Preview */}
      <div className="grid gap-6 xl:grid-cols-[440px_1fr] items-start">
        {/* LEFT EDITOR PANEL */}
        <div className="no-print space-y-4">
          {/* ATS Readiness Strip */}
          <div className="rounded-xl border border-border bg-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                ATS Readiness
              </span>
              <span
                className={cn(
                  "rounded border px-2 py-0.5 font-mono text-xs font-semibold",
                  atsStats.score >= 80
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    : "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                )}
              >
                {atsStats.score}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
              {atsStats.checks.map((c) => (
                <span
                  key={c.label}
                  className={cn(
                    "inline-flex items-center gap-1.5",
                    c.pass ? "text-foreground" : "text-muted-foreground"
                  )}
                >
                  <CheckCircle2
                    className={cn(
                      "h-3 w-3 shrink-0",
                      c.pass ? "text-emerald-500" : "text-border"
                    )}
                  />
                  <span className="truncate">{c.label}</span>
                </span>
              ))}
            </div>
          </div>

          {/* Import From Saved Analysis */}
          {analyses.length > 0 && (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2">
              <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
              <select
                value={activeAnalysis?.analysis_id || ""}
                onChange={(e) => {
                  const found = analyses.find((a) => a.analysis_id === e.target.value);
                  if (found) handleLoadAnalysis(found);
                }}
                className="flex-1 bg-transparent text-xs outline-none truncate"
              >
                {analyses.map((a) => (
                  <option
                    key={a.analysis_id}
                    value={a.analysis_id}
                    className="bg-card text-foreground"
                  >
                    {a.job_title} ({Math.round(a.match_score)}%) — {a.filename}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Editor Tabs */}
          <div className="flex flex-wrap gap-1 rounded-lg border border-border bg-muted/50 p-1">
            {(
              [
                { id: "profile", label: "Profile" },
                { id: "skills", label: "Skills" },
                { id: "experience", label: "Exp" },
                { id: "projects", label: "Projects" },
                { id: "education", label: "Edu" },
                { id: "tailored", label: "Tailored" },
              ] as { id: EditorTab; label: string }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  "flex-1 rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors",
                  tab === t.id
                    ? "bg-background text-foreground shadow-sm border border-border/80"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Active Editor Form */}
          <div className="rounded-xl border border-border bg-card p-4 space-y-4">
            {tab === "profile" && (
              <div className="space-y-3">
                <Input
                  value={draft.full_name}
                  onChange={(e) => setDraft({ ...draft, full_name: e.target.value })}
                  placeholder="Full Name"
                  className="h-9 text-xs"
                />
                <Input
                  value={draft.headline}
                  onChange={(e) => setDraft({ ...draft, headline: e.target.value })}
                  placeholder="Headline (e.g. SDE-1 | Backend Engineer)"
                  className="h-9 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    value={draft.email}
                    onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                    placeholder="Email"
                    className="h-9 text-xs"
                  />
                  <Input
                    value={draft.phone}
                    onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                    placeholder="Phone"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    value={draft.location}
                    onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                    placeholder="City, Country"
                    className="h-9 text-xs"
                  />
                  <Input
                    value={draft.github}
                    onChange={(e) => setDraft({ ...draft, github: e.target.value })}
                    placeholder="GitHub URL"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    value={draft.linkedin}
                    onChange={(e) => setDraft({ ...draft, linkedin: e.target.value })}
                    placeholder="LinkedIn URL"
                    className="h-9 text-xs"
                  />
                  <Input
                    value={draft.portfolio}
                    onChange={(e) => setDraft({ ...draft, portfolio: e.target.value })}
                    placeholder="Portfolio (optional)"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Professional Summary
                  </label>
                  <Textarea
                    value={draft.summary}
                    onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
                    className="min-h-[90px] text-xs"
                  />
                </div>
              </div>
            )}

            {tab === "skills" && (
              <div className="space-y-4">
                <div className="flex gap-2">
                  <Input
                    value={newSkill}
                    onChange={(e) => setNewSkill(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && newSkill.trim()) {
                        e.preventDefault();
                        const val = newSkill.trim();
                        if (!draft.skills.includes(val)) {
                          setDraft({ ...draft, skills: [...draft.skills, val] });
                        }
                        setNewSkill("");
                      }
                    }}
                    placeholder="Add skill (e.g. Kubernetes)"
                    className="h-9 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      const val = newSkill.trim();
                      if (val && !draft.skills.includes(val)) {
                        setDraft({ ...draft, skills: [...draft.skills, val] });
                      }
                      setNewSkill("");
                    }}
                    className="h-9"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {draft.skills.map((skill) => (
                    <span
                      key={skill}
                      className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1 text-xs"
                    >
                      {skill}
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            skills: draft.skills.filter((s) => s !== skill),
                          })
                        }
                        className="text-muted-foreground hover:text-rose-500"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>

                {missingFromActive.length > 0 && (
                  <div className="border-t border-border pt-3 space-y-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Quick-Add Missing JD Keywords
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {missingFromActive.map((kw) => (
                        <button
                          key={kw}
                          type="button"
                          onClick={() => {
                            setDraft({ ...draft, skills: [...draft.skills, kw] });
                            showToast(`Added ${kw}`);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/20"
                        >
                          <Plus className="h-3 w-3" />
                          {kw}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === "experience" && (
              <div className="space-y-4">
                {draft.experience.map((exp, idx) => (
                  <div key={idx} className="space-y-2 rounded-lg border border-border bg-background p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] text-muted-foreground">
                        EXPERIENCE #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            experience: draft.experience.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-muted-foreground hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <Input
                      value={exp.role}
                      onChange={(e) => {
                        const list = [...draft.experience];
                        list[idx] = { ...exp, role: e.target.value };
                        setDraft({ ...draft, experience: list });
                      }}
                      placeholder="Role"
                      className="h-8 text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        value={exp.company}
                        onChange={(e) => {
                          const list = [...draft.experience];
                          list[idx] = { ...exp, company: e.target.value };
                          setDraft({ ...draft, experience: list });
                        }}
                        placeholder="Company"
                        className="h-8 text-xs"
                      />
                      <Input
                        value={exp.duration}
                        onChange={(e) => {
                          const list = [...draft.experience];
                          list[idx] = { ...exp, duration: e.target.value };
                          setDraft({ ...draft, experience: list });
                        }}
                        placeholder="Duration"
                        className="h-8 text-xs"
                      />
                    </div>
                    <Textarea
                      value={exp.highlights.join("\n")}
                      onChange={(e) => {
                        const list = [...draft.experience];
                        list[idx] = {
                          ...exp,
                          highlights: e.target.value.split("\n"),
                        };
                        setDraft({ ...draft, experience: list });
                      }}
                      placeholder="One impact bullet per line..."
                      className="min-h-[82px] text-xs"
                    />
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full gap-1.5 text-xs"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      experience: [
                        ...draft.experience,
                        { role: "", company: "", duration: "", highlights: [""] },
                      ],
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" /> Add Experience
                </Button>
              </div>
            )}

            {tab === "projects" && (
              <div className="space-y-4">
                {draft.projects.map((proj, idx) => (
                  <div key={idx} className="space-y-2 rounded-lg border border-border bg-background p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] text-muted-foreground">
                        PROJECT #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            projects: draft.projects.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-muted-foreground hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <Input
                      value={proj.name}
                      onChange={(e) => {
                        const list = [...draft.projects];
                        list[idx] = { ...proj, name: e.target.value };
                        setDraft({ ...draft, projects: list });
                      }}
                      placeholder="Project Name"
                      className="h-8 text-xs"
                    />
                    <Input
                      value={proj.tech_stack.join(", ")}
                      onChange={(e) => {
                        const list = [...draft.projects];
                        list[idx] = {
                          ...proj,
                          tech_stack: e.target.value
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean),
                        };
                        setDraft({ ...draft, projects: list });
                      }}
                      placeholder="Tech stack (comma-separated)"
                      className="h-8 text-xs"
                    />
                    <Textarea
                      value={proj.highlights.join("\n")}
                      onChange={(e) => {
                        const list = [...draft.projects];
                        list[idx] = {
                          ...proj,
                          highlights: e.target.value.split("\n"),
                        };
                        setDraft({ ...draft, projects: list });
                      }}
                      placeholder="One impact bullet per line..."
                      className="min-h-[82px] text-xs"
                    />
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full gap-1.5 text-xs"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      projects: [
                        ...draft.projects,
                        { name: "", tech_stack: [], summary: "", highlights: [""] },
                      ],
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" /> Add Project
                </Button>
              </div>
            )}

            {tab === "education" && (
              <div className="space-y-4">
                {draft.education.map((ed, idx) => (
                  <div key={idx} className="space-y-2 rounded-lg border border-border bg-background p-3">
                    <Input
                      value={ed.institution}
                      onChange={(e) => {
                        const list = [...draft.education];
                        list[idx] = { ...ed, institution: e.target.value };
                        setDraft({ ...draft, education: list });
                      }}
                      placeholder="University / College"
                      className="h-8 text-xs"
                    />
                    <Input
                      value={ed.degree}
                      onChange={(e) => {
                        const list = [...draft.education];
                        list[idx] = { ...ed, degree: e.target.value };
                        setDraft({ ...draft, education: list });
                      }}
                      placeholder="Degree"
                      className="h-8 text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        value={ed.graduation_year}
                        onChange={(e) => {
                          const list = [...draft.education];
                          list[idx] = { ...ed, graduation_year: e.target.value };
                          setDraft({ ...draft, education: list });
                        }}
                        placeholder="Year (e.g. 2026)"
                        className="h-8 text-xs"
                      />
                      <Input
                        value={ed.grade}
                        onChange={(e) => {
                          const list = [...draft.education];
                          list[idx] = { ...ed, grade: e.target.value };
                          setDraft({ ...draft, education: list });
                        }}
                        placeholder="CGPA / Grade"
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                ))}

                <div className="border-t border-border pt-3 space-y-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Certifications &amp; Achievements
                  </p>
                  <div className="flex gap-2">
                    <Input
                      value={newCert}
                      onChange={(e) => setNewCert(e.target.value)}
                      placeholder="Add achievement..."
                      className="h-8 text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      className="h-8"
                      onClick={() => {
                        if (newCert.trim()) {
                          setDraft({
                            ...draft,
                            certifications: [...draft.certifications, newCert.trim()],
                          });
                          setNewCert("");
                        }
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <div className="space-y-1">
                    {draft.certifications.map((c, i) => (
                      <div key={i} className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate">• {c}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              certifications: draft.certifications.filter((_, j) => j !== i),
                            })
                          }
                          className="text-muted-foreground hover:text-rose-500"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === "tailored" && (
              <div className="space-y-3">
                {!activeAnalysis ? (
                  <div className="py-6 text-center space-y-2">
                    <p className="text-xs text-muted-foreground">
                      Analyze a resume in Resume Studio to unlock tailored bullet imports.
                    </p>
                    <Link href="/resume-studio">
                      <Button variant="outline" size="sm" className="text-xs">
                        Open Resume Studio
                      </Button>
                    </Link>
                  </div>
                ) : (
                  (activeAnalysis.rewritten_bullets || []).map((b, idx) => {
                    const isAccepted = (
                      activeAnalysis.accepted_bullet_indices || []
                    ).includes(idx);
                    return (
                      <div
                        key={idx}
                        className={cn(
                          "space-y-2 rounded-lg border p-3 text-xs",
                          isAccepted
                            ? "border-emerald-500/40 bg-emerald-500/[0.04]"
                            : "border-border bg-background"
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {isAccepted ? "✓ Accepted" : `Suggestion #${idx + 1}`}
                          </span>
                        </div>
                        <p className="leading-relaxed">{b.improved}</p>
                        <div className="flex flex-wrap gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-6 px-2 text-[10px]"
                            onClick={() => handleApplyBulletToProject(b)}
                          >
                            + Add to Project
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-6 px-2 text-[10px]"
                            onClick={() => handleApplyBulletToExperience(b)}
                          >
                            + Add to Exp
                          </Button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            <div className="flex justify-end border-t border-border pt-3">
              <button
                type="button"
                onClick={() => {
                  setDraft(DEFAULT_DRAFT);
                  showToast("Reset to default template");
                }}
                className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="h-3 w-3" /> Reset sample
              </button>
            </div>
          </div>

          <VersionHistory
            currentDraft={draft}
            onRestore={(payload, label) => {
              setDraft(payload);
              showToast(`Restored "${label}"`);
            }}
          />
        </div>

        {/* RIGHT: LIVE A4 ATS WHITE PAPER PREVIEW */}
        <div className="flex justify-center overflow-x-auto pb-8">
          <article
            className={cn(
              "resume-print-sheet w-full max-w-[760px] rounded-xl border border-border bg-white text-zinc-900 shadow-2xl shadow-black/15",
              isCompact ? "p-8 text-[11.5px] leading-[1.35]" : "p-10 text-[12.5px] leading-[1.45]"
            )}
          >
            {/* Header */}
            <header
              className={cn(
                "pb-3 mb-4 border-b-2",
                isModern ? "border-indigo-600" : "border-zinc-900"
              )}
            >
              <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
                {draft.full_name || "Your Name"}
              </h2>
              {draft.headline && (
                <p
                  className={cn(
                    "mt-0.5 text-xs font-medium",
                    isModern ? "text-indigo-600" : "text-zinc-700"
                  )}
                >
                  {draft.headline}
                </p>
              )}
              <p className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] text-zinc-600">
                {[
                  draft.email,
                  draft.phone,
                  draft.location,
                  draft.github,
                  draft.linkedin,
                  draft.portfolio,
                ]
                  .filter(Boolean)
                  .map((item, i) => (
                    <span key={i}>
                      {i > 0 && <span className="mr-2.5 text-zinc-300">|</span>}
                      {item}
                    </span>
                  ))}
              </p>
            </header>

            {/* Summary */}
            {draft.summary.trim() && (
              <section className="mb-4">
                <h3
                  className={cn(
                    "mb-1.5 border-b pb-0.5 text-[11px] font-bold uppercase tracking-widest",
                    isModern
                      ? "border-indigo-200 text-indigo-700"
                      : "border-zinc-300 text-zinc-900"
                  )}
                >
                  Summary
                </h3>
                <p className="text-zinc-800">{draft.summary}</p>
              </section>
            )}

            {/* Skills */}
            {draft.skills.length > 0 && (
              <section className="mb-4">
                <h3
                  className={cn(
                    "mb-1.5 border-b pb-0.5 text-[11px] font-bold uppercase tracking-widest",
                    isModern
                      ? "border-indigo-200 text-indigo-700"
                      : "border-zinc-300 text-zinc-900"
                  )}
                >
                  Technical Skills
                </h3>
                <p className="text-zinc-800">{draft.skills.join(", ")}</p>
              </section>
            )}

            {/* Experience */}
            {draft.experience.length > 0 && (
              <section className="mb-4">
                <h3
                  className={cn(
                    "mb-1.5 border-b pb-0.5 text-[11px] font-bold uppercase tracking-widest",
                    isModern
                      ? "border-indigo-200 text-indigo-700"
                      : "border-zinc-300 text-zinc-900"
                  )}
                >
                  Experience
                </h3>
                <div className={isCompact ? "space-y-2" : "space-y-3"}>
                  {draft.experience.map((exp, i) => (
                    <div key={i}>
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="font-bold text-zinc-950">
                          {exp.role}
                          {exp.company ? (
                            <span className="font-medium text-zinc-700">
                              {" "}— {exp.company}
                            </span>
                          ) : null}
                        </p>
                        <span className="shrink-0 text-[11px] text-zinc-500">
                          {exp.duration}
                        </span>
                      </div>
                      <ul className="mt-1 list-disc pl-4 space-y-0.5 text-zinc-800">
                        {exp.highlights
                          .filter((h) => h.trim())
                          .map((h, j) => (
                            <li key={j}>{h}</li>
                          ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Projects */}
            {draft.projects.length > 0 && (
              <section className="mb-4">
                <h3
                  className={cn(
                    "mb-1.5 border-b pb-0.5 text-[11px] font-bold uppercase tracking-widest",
                    isModern
                      ? "border-indigo-200 text-indigo-700"
                      : "border-zinc-300 text-zinc-900"
                  )}
                >
                  Projects
                </h3>
                <div className={isCompact ? "space-y-2" : "space-y-3"}>
                  {draft.projects.map((proj, i) => (
                    <div key={i}>
                      <p className="font-bold text-zinc-950">
                        {proj.name}
                        {proj.tech_stack.length > 0 && (
                          <span className="font-normal text-zinc-600">
                            {" "}· {proj.tech_stack.join(", ")}
                          </span>
                        )}
                      </p>
                      {proj.summary && (
                        <p className="text-[11px] italic text-zinc-600">
                          {proj.summary}
                        </p>
                      )}
                      <ul className="mt-1 list-disc pl-4 space-y-0.5 text-zinc-800">
                        {proj.highlights
                          .filter((h) => h.trim())
                          .map((h, j) => (
                            <li key={j}>{h}</li>
                          ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Education */}
            {draft.education.length > 0 && (
              <section className="mb-4">
                <h3
                  className={cn(
                    "mb-1.5 border-b pb-0.5 text-[11px] font-bold uppercase tracking-widest",
                    isModern
                      ? "border-indigo-200 text-indigo-700"
                      : "border-zinc-300 text-zinc-900"
                  )}
                >
                  Education
                </h3>
                <div className="space-y-2">
                  {draft.education.map((ed, i) => (
                    <div key={i} className="flex items-baseline justify-between gap-2">
                      <div>
                        <p className="font-bold text-zinc-950">{ed.institution}</p>
                        <p className="text-[11px] text-zinc-700">
                          {ed.degree}
                          {ed.grade ? ` · ${ed.grade}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] text-zinc-500">
                        {ed.graduation_year}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Certifications */}
            {draft.certifications.length > 0 && (
              <section>
                <h3
                  className={cn(
                    "mb-1.5 border-b pb-0.5 text-[11px] font-bold uppercase tracking-widest",
                    isModern
                      ? "border-indigo-200 text-indigo-700"
                      : "border-zinc-300 text-zinc-900"
                  )}
                >
                  Certifications &amp; Achievements
                </h3>
                <ul className="list-disc pl-4 space-y-0.5 text-zinc-800">
                  {draft.certifications.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </section>
            )}
          </article>
        </div>
      </div>
    </div>
  );
}

export default function ResumeBuilderPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center text-xs text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading ATS Resume Builder...
        </div>
      }
    >
      <ResumeBuilderContent />
    </Suspense>
  );
}
