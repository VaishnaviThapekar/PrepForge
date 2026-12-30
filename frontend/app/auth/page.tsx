"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2, LogOut, User } from "lucide-react";
import { fetchCurrentUser, loginUser, registerUser } from "@/lib/api";
import type { UserProfile } from "@/lib/types";
import { TARGET_TRACKS } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const TOKEN_KEY = "prepforge-auth-token";
const USER_KEY = "prepforge-auth-user";

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [targetTrack, setTargetTrack] = useState("Off-Campus SDE-1");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = window.localStorage.getItem(TOKEN_KEY);
    if (!token) return;
    fetchCurrentUser(token)
      .then((user) => {
        setCurrentUser(user);
        window.localStorage.setItem(USER_KEY, JSON.stringify(user));
      })
      .catch(() => {
        window.localStorage.removeItem(TOKEN_KEY);
        window.localStorage.removeItem(USER_KEY);
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res =
        mode === "register"
          ? await registerUser({
              full_name: fullName,
              email,
              password,
              target_track: targetTrack,
            })
          : await loginUser({ email, password });
      window.localStorage.setItem(TOKEN_KEY, res.access_token);
      window.localStorage.setItem(USER_KEY, JSON.stringify(res.user));
      setCurrentUser(res.user);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = () => {
    window.localStorage.removeItem(TOKEN_KEY);
    window.localStorage.removeItem(USER_KEY);
    setCurrentUser(null);
  };

  return (
    <div className="mx-auto flex min-h-[82vh] max-w-md items-center justify-center px-5 py-12">
      <div className="w-full rounded-2xl border border-border bg-card p-6 sm:p-8 space-y-6 shadow-sm">
        {currentUser ? (
          <div className="space-y-5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-semibold">{currentUser.full_name}</h1>
              <p className="text-xs text-muted-foreground">{currentUser.email}</p>
              <p className="mt-1 text-xs text-primary">{currentUser.target_track}</p>
            </div>
            <div className="flex flex-col gap-2">
              <Button size="sm" onClick={() => router.push("/dashboard")}>
                Go to Overview
              </Button>
              <Button variant="outline" size="sm" onClick={handleLogout} className="gap-1.5">
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-1.5 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-background">
                <User className="h-4 w-4 text-primary" />
              </div>
              <h1 className="text-xl font-semibold tracking-tight">
                {mode === "login" ? "Sign in to PrepForge" : "Create your account"}
              </h1>
              <p className="text-xs text-muted-foreground">
                Save your target track and profile. Guest/Demo mode stays available anytime.
              </p>
            </div>

            <div className="grid grid-cols-2 rounded-lg border border-border bg-muted/50 p-1">
              {(["login", "register"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMode(m);
                    setError(null);
                  }}
                  className={cn(
                    "rounded-md py-1.5 text-xs font-medium transition-colors",
                    mode === m
                      ? "bg-background text-foreground shadow-sm border border-border/80"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {m === "login" ? "Sign In" : "Sign Up"}
                </button>
              ))}
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === "register" && (
                <Input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Full Name"
                  className="h-10 text-xs"
                />
              )}
              <Input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@college.edu"
                className="h-10 text-xs"
              />
              <Input
                required
                type="password"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 6 chars)"
                className="h-10 text-xs"
              />
              {mode === "register" && (
                <select
                  value={targetTrack}
                  onChange={(e) => setTargetTrack(e.target.value)}
                  className="h-10 w-full rounded-lg border border-input bg-background px-3 text-xs outline-none"
                >
                  {TARGET_TRACKS.map((t) => (
                    <option key={t.value} value={t.value} className="bg-card">
                      {t.label}
                    </option>
                  ))}
                </select>
              )}
              <Button type="submit" disabled={submitting} className="w-full h-10 text-xs gap-1.5">
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {mode === "login" ? "Sign In" : "Create Account"}
              </Button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
