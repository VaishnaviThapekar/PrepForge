"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Brain,
  Briefcase,
  Building2,
  Cloud,
  Cog,
  Cpu,
  FileCheck2,
  FileText,
  FlaskConical,
  Layers,
  LayoutGrid,
  Loader2,
  Moon,
  Palette,
  Search,
  Server,
  Sun,
  TrendingUp,
  User,
  Zap,
} from "lucide-react";
import { analyzeSampleResume, startInterview } from "@/lib/api";
import type { TargetTrack } from "@/lib/types";
import { COLOR_PALETTES, useTheme } from "./theme-provider";
import { cn } from "@/lib/utils";

interface CommandItem {
  id: string;
  label: string;
  group: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  action: () => void | Promise<void>;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const router = useRouter();
  const { theme, toggleTheme, setPalette } = useTheme();
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const launchInstantInterview = async (track: TargetTrack, id: string) => {
    setBusyId(id);
    try {
      const analysis = await analyzeSampleResume({ targetTrack: track });
      if (analysis.resume_id && analysis.job_target_id) {
        const session = await startInterview({
          resumeId: analysis.resume_id,
          jobTargetId: analysis.job_target_id,
        });
        onClose();
        router.push(`/interview/${session.session_id}`);
      }
    } finally {
      setBusyId(null);
    }
  };

  const items: CommandItem[] = useMemo(
    () => [
      {
        id: "nav-dashboard",
        label: "Go to Overview",
        group: "Navigation",
        hint: "G D",
        icon: LayoutGrid,
        action: () => {
          onClose();
          router.push("/dashboard");
        },
      },
      {
        id: "nav-resume",
        label: "Open Resume Studio",
        group: "Navigation",
        hint: "G R",
        icon: FileText,
        action: () => {
          onClose();
          router.push("/resume-studio");
        },
      },
      {
        id: "nav-builder",
        label: "Open ATS Resume Builder & PDF Export",
        group: "Navigation",
        hint: "G B",
        icon: FileCheck2,
        action: () => {
          onClose();
          router.push("/resume-builder");
        },
      },
      {
        id: "nav-practice",
        label: "Open CS Practice Hub (Quiz & Flashcards)",
        group: "Navigation",
        hint: "G P",
        icon: BookOpen,
        action: () => {
          onClose();
          router.push("/practice");
        },
      },
      {
        id: "nav-hub",
        label: "Open Prep Lab (Packs, Aptitude, STAR & AI Quiz)",
        group: "Navigation",
        hint: "G L",
        icon: FlaskConical,
        action: () => {
          onClose();
          router.push("/hub");
        },
      },
      {
        id: "nav-tracker",
        label: "Open Job Application Tracker (Kanban)",
        group: "Navigation",
        hint: "G T",
        icon: Briefcase,
        action: () => {
          onClose();
          router.push("/tracker");
        },
      },
      {
        id: "nav-auth",
        label: "Account / Sign In",
        group: "Navigation",
        icon: User,
        action: () => {
          onClose();
          router.push("/auth");
        },
      },
      {
        id: "demo-sde",
        label: "Start Instant Mock Interview — SDE-1",
        group: "Quick Launch",
        hint: "Sample PDF",
        icon: Layers,
        action: () => launchInstantInterview("Off-Campus SDE-1", "demo-sde"),
      },
      {
        id: "demo-barc",
        label: "Start Instant Mock Interview — BARC/ISRO CS",
        group: "Quick Launch",
        hint: "Sample PDF",
        icon: Cpu,
        action: () => launchInstantInterview("BARC/ISRO CS", "demo-barc"),
      },
      {
        id: "demo-backend",
        label: "Start Instant Mock Interview — Backend Engineer",
        group: "Quick Launch",
        hint: "Sample PDF",
        icon: Server,
        action: () => launchInstantInterview("Backend Engineer", "demo-backend"),
      },
      {
        id: "demo-ml",
        label: "Start Instant Mock Interview — Data Science & ML",
        group: "Quick Launch",
        hint: "Data & AI",
        icon: Brain,
        action: () => launchInstantInterview("Data Science & ML", "demo-ml"),
      },
      {
        id: "demo-devops",
        label: "Start Instant Mock Interview — Cloud & DevOps",
        group: "Quick Launch",
        hint: "Infra",
        icon: Cloud,
        action: () => launchInstantInterview("Cloud & DevOps", "demo-devops"),
      },
      {
        id: "demo-ece",
        label: "Start Instant Mock Interview — Electronics & Embedded (ECE)",
        group: "Quick Launch",
        hint: "Core ECE",
        icon: Cpu,
        action: () => launchInstantInterview("Electronics & Embedded (ECE)", "demo-ece"),
      },
      {
        id: "demo-mech",
        label: "Start Instant Mock Interview — Mechanical & Aerospace",
        group: "Quick Launch",
        hint: "Core ME",
        icon: Cog,
        action: () => launchInstantInterview("Mechanical & Aerospace", "demo-mech"),
      },
      {
        id: "demo-civil",
        label: "Start Instant Mock Interview — Civil & Structural",
        group: "Quick Launch",
        hint: "Core CE",
        icon: Building2,
        action: () => launchInstantInterview("Civil & Structural", "demo-civil"),
      },
      {
        id: "demo-pm",
        label: "Start Instant Mock Interview — Product & Business Analyst",
        group: "Quick Launch",
        hint: "Product",
        icon: TrendingUp,
        action: () => launchInstantInterview("Product & Business Analyst", "demo-pm"),
      },
      {
        id: "demo-ux",
        label: "Start Instant Mock Interview — UI/UX & Product Design",
        group: "Quick Launch",
        hint: "Design",
        icon: Palette,
        action: () => launchInstantInterview("UI/UX & Product Design", "demo-ux"),
      },
      {
        id: "toggle-theme",
        label: `Switch to ${theme === "dark" ? "Light" : "Dark"} Mode`,
        group: "Preferences",
        icon: theme === "dark" ? Sun : Moon,
        action: () => {
          toggleTheme();
          onClose();
        },
      },
      ...COLOR_PALETTES.map((p) => ({
        id: `palette-${p.id}`,
        label: `Color Template — ${p.label}`,
        group: "Preferences",
        icon: Palette,
        action: () => {
          setPalette(p.id);
          onClose();
        },
      })),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [theme, router, onClose]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q)
    );
  }, [items, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-[14vh] backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-xl border border-border bg-popover shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-border px-4 py-3">
          <Search className="h-4 w-4 text-muted-foreground shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search commands, launch a mock interview..."
            className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <kbd className="kbd">ESC</kbd>
        </div>

        <div className="max-h-[340px] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              No matching commands found.
            </div>
          ) : (
            ["Navigation", "Quick Launch", "Preferences"].map((group) => {
              const groupItems = filtered.filter((i) => i.group === group);
              if (groupItems.length === 0) return null;
              return (
                <div key={group} className="mb-2 last:mb-0">
                  <p className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {group}
                  </p>
                  {groupItems.map((item) => {
                    const Icon = item.icon;
                    const isBusy = busyId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={Boolean(busyId)}
                        onClick={item.action}
                        className={cn(
                          "flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-accent",
                          isBusy && "bg-accent"
                        )}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {isBusy ? (
                            <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />
                          ) : (
                            <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
                          )}
                          <span className="truncate font-medium">
                            {item.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.hint && (
                            <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                              {item.hint}
                            </span>
                          )}
                          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground/60" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border bg-muted/40 px-4 py-2 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Zap className="h-3 w-3 text-primary" />
            Works with zero API key in Demo Mode
          </span>
          <span>PrepForge Palette</span>
        </div>
      </div>
    </div>
  );
}
