"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Loader2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  createJobApplication,
  deleteJobApplication,
  listJobApplications,
  updateJobApplication,
} from "@/lib/api";
import type { ApplicationStage, JobApplication } from "@/lib/types";
import { APPLICATION_STAGES, TARGET_TRACKS } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const STAGE_DOT: Record<ApplicationStage, string> = {
  Saved: "bg-zinc-400",
  Applied: "bg-blue-500",
  OA: "bg-amber-500",
  Technical: "bg-primary",
  HR: "bg-purple-500",
  Offer: "bg-emerald-500",
};

export default function TrackerPage() {
  const [items, setItems] = useState<JobApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [track, setTrack] = useState("Off-Campus SDE-1");
  const [stage, setStage] = useState<ApplicationStage>("Saved");
  const [compensation, setCompensation] = useState("");
  const [location, setLocation] = useState("");
  const [jobUrl, setJobUrl] = useState("");
  const [deadline, setDeadline] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    listJobApplications()
      .then(setItems)
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Could not load applications.")
      )
      .finally(() => setLoading(false));
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company.trim() || !role.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const created = await createJobApplication({
        company,
        role,
        track,
        stage,
        compensation: compensation || undefined,
        location: location || undefined,
        job_url: jobUrl || undefined,
        deadline: deadline || undefined,
        notes: notes || undefined,
      });
      setItems((prev) => [created, ...prev]);
      setCompany("");
      setRole("");
      setCompensation("");
      setLocation("");
      setJobUrl("");
      setDeadline("");
      setNotes("");
      setShowAdd(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save application.");
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (item: JobApplication, nextStage: ApplicationStage) => {
    setItems((prev) =>
      prev.map((x) => (x.id === item.id ? { ...x, stage: nextStage } : x))
    );
    try {
      await updateJobApplication(item.id, { stage: nextStage });
    } catch {
      // Revert on failure
      setItems((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, stage: item.stage } : x))
      );
    }
  };

  const handleDelete = async (id: string) => {
    setItems((prev) => prev.filter((x) => x.id !== id));
    await deleteJobApplication(id).catch(() => {});
  };

  return (
    <div className="mx-auto max-w-[1400px] px-5 py-8 sm:px-8 space-y-6">
      <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Job Application Tracker</h1>
          <p className="text-sm text-muted-foreground">
            Track every company &amp; exam across Saved → Applied → OA → Technical → HR → Offer.
          </p>
        </div>

        <Button size="sm" onClick={() => setShowAdd((v) => !v)} className="h-9 gap-1.5 text-xs">
          {showAdd ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {showAdd ? "Cancel" : "Add Application"}
        </Button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}

      {showAdd && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-border bg-card p-5 space-y-4"
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              required
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Company / Exam (e.g. BARC, Amazon)"
              className="h-9 text-xs"
            />
            <Input
              required
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Role (e.g. SDE-1, Scientific Officer)"
              className="h-9 text-xs"
            />
            <select
              value={track}
              onChange={(e) => setTrack(e.target.value)}
              className="h-9 rounded-lg border border-input bg-background px-3 text-xs outline-none"
            >
              {TARGET_TRACKS.map((t) => (
                <option key={t.value} value={t.value} className="bg-card">
                  {t.label}
                </option>
              ))}
            </select>
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value as ApplicationStage)}
              className="h-9 rounded-lg border border-input bg-background px-3 text-xs outline-none"
            >
              {APPLICATION_STAGES.map((s) => (
                <option key={s} value={s} className="bg-card">
                  {s}
                </option>
              ))}
            </select>
            <Input
              value={compensation}
              onChange={(e) => setCompensation(e.target.value)}
              placeholder="CTC / Stipend (optional)"
              className="h-9 text-xs"
            />
            <Input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location / Remote"
              className="h-9 text-xs"
            />
            <Input
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              placeholder="Deadline (e.g. Jan 15)"
              className="h-9 text-xs"
            />
            <Input
              value={jobUrl}
              onChange={(e) => setJobUrl(e.target.value)}
              placeholder="Job URL (optional)"
              className="h-9 text-xs"
            />
          </div>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Referral contact, round notes, syllabus links..."
            className="min-h-[60px] text-xs"
          />
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={saving} className="gap-1.5 text-xs">
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save to Board
            </Button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex min-h-[260px] items-center justify-center text-xs text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-primary" />
          Loading pipeline...
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-6 items-start">
          {APPLICATION_STAGES.map((col, colIdx) => {
            const colItems = items.filter((i) => i.stage === col);
            return (
              <div
                key={col}
                className="flex min-h-[280px] flex-col gap-2.5 rounded-xl border border-border bg-card/60 p-3"
              >
                <div className="flex items-center justify-between px-1 pb-1">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold">
                    <span className={cn("h-2 w-2 rounded-full", STAGE_DOT[col])} />
                    {col}
                  </span>
                  <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                    {colItems.length}
                  </span>
                </div>

                {colItems.length === 0 ? (
                  <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border/70 p-4 text-center text-[10px] text-muted-foreground">
                    No roles
                  </div>
                ) : (
                  colItems.map((card) => (
                    <div
                      key={card.id}
                      className="rounded-lg border border-border bg-background p-3 space-y-2 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold">{card.company}</p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {card.role}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDelete(card.id)}
                          className="text-muted-foreground hover:text-rose-500"
                          title="Delete"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1 text-[10px] text-muted-foreground">
                        {card.compensation && (
                          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-foreground">
                            {card.compensation}
                          </span>
                        )}
                        {card.deadline && (
                          <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-amber-600 dark:text-amber-400">
                            Due {card.deadline}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between border-t border-border/70 pt-2">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={colIdx === 0}
                            onClick={() =>
                              handleMove(card, APPLICATION_STAGES[colIdx - 1])
                            }
                            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30"
                            title="Move left"
                          >
                            <ArrowLeft className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={colIdx === APPLICATION_STAGES.length - 1}
                            onClick={() =>
                              handleMove(card, APPLICATION_STAGES[colIdx + 1])
                            }
                            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30"
                            title="Move right"
                          >
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2 text-[10px]">
                          <Link
                            href={`/resume-studio?track=${encodeURIComponent(card.track)}`}
                            className="text-primary hover:underline"
                          >
                            Tailor
                          </Link>
                          {card.job_url && (
                            <a
                              href={card.job_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-muted-foreground hover:text-foreground"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
