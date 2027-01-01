"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Brain,
  Briefcase,
  Building2,
  Cloud,
  Cog,
  Command,
  Cpu,
  FileCheck2,
  FileText,
  FlaskConical,
  Layers,
  LayoutGrid,
  Menu,
  Moon,
  Palette,
  Sun,
  TrendingUp,
  User,
  X,
} from "lucide-react";
import { checkBackendHealth } from "@/lib/api";
import type { BackendHealth } from "@/lib/types";
import { COLOR_PALETTES, useTheme } from "./theme-provider";
import { CommandPalette } from "./command-palette";
import { CursorSpotlight, ScrollProgressBar } from "@/components/ui/motion-effects";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const PRIMARY_NAV = [
  { href: "/dashboard", label: "Overview", icon: LayoutGrid },
  { href: "/resume-studio", label: "Resume Studio", icon: FileText },
  { href: "/resume-builder", label: "ATS Builder", icon: FileCheck2 },
  { href: "/practice", label: "Practice Hub", icon: BookOpen },
  { href: "/hub", label: "Prep Lab", icon: FlaskConical },
  { href: "/tracker", label: "Job Tracker", icon: Briefcase },
];

const TRACK_SHORTCUTS = [
  { label: "SDE-1 & Backend", track: "Off-Campus SDE-1", icon: Layers },
  { label: "BARC / ISRO CS", track: "BARC/ISRO CS", icon: Cpu },
  { label: "Data Science & ML", track: "Data Science & ML", icon: Brain },
  { label: "Cloud & DevOps", track: "Cloud & DevOps", icon: Cloud },
  { label: "Electronics (ECE)", track: "Electronics & Embedded (ECE)", icon: Cpu },
  { label: "Mechanical", track: "Mechanical & Aerospace", icon: Cog },
  { label: "Civil & Structural", track: "Civil & Structural", icon: Building2 },
  { label: "Product & BA", track: "Product & Business Analyst", icon: TrendingUp },
  { label: "UI/UX Design", track: "UI/UX & Product Design", icon: Palette },
];

const PROVIDER_LABELS: Record<string, string> = {
  demo: "Demo Mode",
  openai: "OpenAI",
  gemini: "Gemini",
  groq: "Groq",
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { theme, palette, toggleTheme, setPalette } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [health, setHealth] = useState<BackendHealth | null>(null);

  const isLanding = pathname === "/";

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    let active = true;
    checkBackendHealth().then((res) => {
      if (active) setHealth(res);
    });
    return () => {
      active = false;
    };
  }, [pathname]);

  // Render the flagship public landing page edge-to-edge without the app sidebar
  if (isLanding) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <ScrollProgressBar />
        <CursorSpotlight />
        {children}
        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      </div>
    );
  }

  const providerKey = health?.metadata?.ai_provider || "demo";
  const providerLabel = PROVIDER_LABELS[providerKey] || providerKey;
  const dbLabel = health?.metadata?.database_backend || "offline";

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Brand Header */}
      <div className="flex h-14 items-center justify-between border-b border-border px-4">
        <Link
          href="/"
          className="flex items-center gap-2.5 group"
          onClick={() => setMobileOpen(false)}
        >
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-foreground text-background shadow-sm">
            <svg
              viewBox="0 0 16 16"
              fill="none"
              className="h-3.5 w-3.5"
              aria-hidden="true"
            >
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
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle theme"
          className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          {theme === "dark" ? (
            <Sun className="h-3.5 w-3.5" />
          ) : (
            <Moon className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {/* Cmd+K Search Trigger */}
      <div className="px-3 pt-3 pb-2">
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            setPaletteOpen(true);
          }}
          className="flex w-full items-center justify-between rounded-lg border border-border bg-background/80 px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:border-foreground/20 hover:text-foreground"
        >
          <span className="flex items-center gap-2">
            <Command className="h-3.5 w-3.5" />
            Quick actions...
          </span>
          <kbd className="kbd">⌘K</kbd>
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-3">
        <div className="space-y-0.5">
          <p className="px-2.5 pb-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            Workspace
          </p>
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== "/" && pathname?.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors",
                  active
                    ? "bg-accent text-foreground shadow-[inset_2px_0_0_hsl(var(--primary))]"
                    : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </div>

        <div className="space-y-0.5">
          <p className="px-2.5 pb-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            Target Tracks
          </p>
          {TRACK_SHORTCUTS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.track}
                href={`/resume-studio?track=${encodeURIComponent(item.track)}`}
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Engine Status, Color Templates & Account Footer */}
      <div className="border-t border-border p-3 space-y-2">
        <div className="flex items-center justify-between rounded-lg border border-border bg-background/70 px-2.5 py-2">
          <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            Theme
          </span>
          <div className="flex items-center gap-1.5">
            {COLOR_PALETTES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPalette(p.id)}
                title={p.label}
                aria-label={`Switch to ${p.label} theme`}
                className={cn(
                  "h-3.5 w-3.5 rounded-full transition-transform hover:scale-125",
                  palette === p.id
                    ? "ring-2 ring-offset-1 ring-offset-background ring-foreground scale-110"
                    : "opacity-75 hover:opacity-100"
                )}
                style={{ backgroundColor: p.swatch }}
              />
            ))}
          </div>
        </div>
        <Link
          href="/auth"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2 rounded-lg border border-border bg-background/70 px-2.5 py-2 text-xs font-medium text-muted-foreground transition-colors hover:border-foreground/20 hover:text-foreground"
        >
          <User className="h-3.5 w-3.5 text-primary" />
          <span className="truncate">Account / Sign In</span>
        </Link>
        <div className="rounded-lg border border-border bg-background/70 p-2.5 space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1.5 font-medium">
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  !health
                    ? "bg-rose-500"
                    : providerKey === "demo"
                    ? "bg-amber-500"
                    : "bg-emerald-500"
                )}
              />
              {health ? providerLabel : "API Offline"}
            </span>
            <span className="font-mono text-[10px] text-muted-foreground">
              {health?.database_connected ? "OK" : "ERR"}
            </span>
          </div>
          <p className="truncate font-mono text-[10px] text-muted-foreground">
            {health ? dbLabel : "Start localhost:8000"}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-[232px] lg:border-r lg:border-border lg:bg-card/60 lg:backdrop-blur-sm">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="h-full w-[250px] border-r border-border bg-card shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end p-2 lg:hidden absolute right-2 top-2">
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => setMobileOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-[232px]">
        {/* Compact Mobile Header */}
        <header className="no-print sticky top-0 z-20 flex h-12 items-center justify-between border-b border-border bg-background/85 px-4 backdrop-blur-md lg:hidden">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </Button>
            <span className="text-sm font-semibold tracking-tight">PrepForge</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 text-xs"
            onClick={() => setPaletteOpen(true)}
          >
            <Command className="h-3 w-3" />K
          </Button>
        </header>

        <main key={pathname} className="flex-1 min-w-0 animate-page-enter">
          {children}
        </main>
      </div>

      <ScrollProgressBar />
      <CursorSpotlight />
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
