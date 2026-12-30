"use client";

import { useEffect, useMemo, useState } from "react";
import { GitCompare, History, RotateCcw, Save, Trash2 } from "lucide-react";
import type { ResumeBuilderPayload } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface SavedVersion {
  id: string;
  label: string;
  savedAt: string;
  payload: ResumeBuilderPayload;
}

const VERSIONS_KEY = "prepforge-resume-versions-v1";

interface VersionHistoryProps {
  currentDraft: ResumeBuilderPayload;
  onRestore: (payload: ResumeBuilderPayload, label: string) => void;
}

export function VersionHistory({ currentDraft, onRestore }: VersionHistoryProps) {
  const [versions, setVersions] = useState<SavedVersion[]>([]);
  const [label, setLabel] = useState("");
  const [compareId, setCompareId] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(VERSIONS_KEY);
      if (raw) setVersions(JSON.parse(raw) as SavedVersion[]);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const persist = (next: SavedVersion[]) => {
    setVersions(next);
    try {
      window.localStorage.setItem(VERSIONS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  const handleSave = () => {
    const name = label.trim() || `v${versions.length + 1} · ${currentDraft.template}`;
    const snap: SavedVersion = {
      id: `${Date.now()}`,
      label: name,
      savedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      payload: JSON.parse(JSON.stringify(currentDraft)) as ResumeBuilderPayload,
    };
    persist([snap, ...versions].slice(0, 12));
    setLabel("");
  };

  const compareTarget = useMemo(
    () => versions.find((v) => v.id === compareId) ?? null,
    [versions, compareId]
  );

  const diff = useMemo(() => {
    if (!compareTarget) return null;
    const oldSkills = new Set(compareTarget.payload.skills);
    const curSkills = new Set(currentDraft.skills);
    const addedSkills = currentDraft.skills.filter((s) => !oldSkills.has(s));
    const removedSkills = compareTarget.payload.skills.filter((s) => !curSkills.has(s));
    const oldBullets =
      compareTarget.payload.experience.reduce((a, e) => a + e.highlights.length, 0) +
      compareTarget.payload.projects.reduce((a, p) => a + p.highlights.length, 0);
    const curBullets =
      currentDraft.experience.reduce((a, e) => a + e.highlights.length, 0) +
      currentDraft.projects.reduce((a, p) => a + p.highlights.length, 0);
    return { addedSkills, removedSkills, bulletDelta: curBullets - oldBullets };
  }, [compareTarget, currentDraft]);

  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <History className="h-3.5 w-3.5 text-primary" />
          Version History
        </span>
        <span className="font-mono text-[10px] text-muted-foreground">
          {versions.length} saved
        </span>
      </div>

      <div className="flex gap-2">
        <Input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Snapshot label (e.g. Amazon v1)"
          className="h-8 text-xs"
        />
        <Button type="button" size="sm" onClick={handleSave} className="h-8 gap-1 text-xs shrink-0">
          <Save className="h-3 w-3" /> Save
        </Button>
      </div>

      {versions.length > 0 && (
        <div className="max-h-[150px] space-y-1.5 overflow-y-auto">
          {versions.map((v) => (
            <div
              key={v.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-2.5 py-1.5 text-[11px]"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{v.label}</p>
                <p className="font-mono text-[9px] text-muted-foreground">
                  {v.savedAt} · {v.payload.skills.length} skills
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCompareId(compareId === v.id ? null : v.id)}
                  className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-primary"
                  title="Diff vs current"
                >
                  <GitCompare className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onRestore(v.payload, v.label)}
                  className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                  title="Restore snapshot"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => persist(versions.filter((x) => x.id !== v.id))}
                  className="rounded p-1 text-muted-foreground hover:text-rose-500"
                  title="Delete snapshot"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {compareTarget && diff && (
        <div className="rounded-lg border border-primary/30 bg-primary/[0.04] p-2.5 text-[11px] space-y-1.5">
          <p className="font-medium">
            Diff: Current vs <span className="text-primary">{compareTarget.label}</span>
          </p>
          <p className="text-muted-foreground">
            Bullet count delta:{" "}
            <span className="font-mono text-foreground">
              {diff.bulletDelta >= 0 ? `+${diff.bulletDelta}` : diff.bulletDelta}
            </span>
          </p>
          {diff.addedSkills.length > 0 && (
            <p className="text-emerald-600 dark:text-emerald-400">
              + Skills: {diff.addedSkills.join(", ")}
            </p>
          )}
          {diff.removedSkills.length > 0 && (
            <p className="text-rose-600 dark:text-rose-400">
              − Skills: {diff.removedSkills.join(", ")}
            </p>
          )}
          {diff.addedSkills.length === 0 &&
            diff.removedSkills.length === 0 &&
            diff.bulletDelta === 0 && (
              <p className="text-muted-foreground">No skill or bullet count changes.</p>
            )}
        </div>
      )}
    </div>
  );
}
