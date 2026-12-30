"use client";

import { useEffect, useRef, useState } from "react";
import {
  Circle,
  Download,
  Eraser,
  MoveRight,
  PenTool,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/layout/theme-provider";
import { cn } from "@/lib/utils";

type DrawTool = "pen" | "rect" | "circle" | "arrow" | "eraser";

const COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#e4e4e7", "#18181b"];

interface WhiteboardCanvasProps {
  onClose?: () => void;
}

export function WhiteboardCanvas({ onClose }: WhiteboardCanvasProps) {
  const { theme } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapshotRef = useRef<ImageData | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const drawingRef = useRef(false);

  const [tool, setTool] = useState<DrawTool>("pen");
  const [color, setColor] = useState("#6366f1");

  const bgColor = theme === "dark" ? "#0c0c0f" : "#ffffff";

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Subtle engineering dot grid
    ctx.fillStyle = theme === "dark" ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)";
    for (let x = 20; x < canvas.width; x += 24) {
      for (let y = 20; y < canvas.height; y += 24) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const pt = getCoords(e);
    drawingRef.current = true;
    startRef.current = pt;
    snapshotRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = tool === "eraser" ? bgColor : color;
    ctx.lineWidth = tool === "eraser" ? 18 : 2.5;

    if (tool === "pen" || tool === "eraser") {
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx || !startRef.current) return;

    const pt = getCoords(e);
    if (tool === "pen" || tool === "eraser") {
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      return;
    }

    if (snapshotRef.current) {
      ctx.putImageData(snapshotRef.current, 0, 0);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    const sx = startRef.current.x;
    const sy = startRef.current.y;

    if (tool === "rect") {
      ctx.strokeRect(sx, sy, pt.x - sx, pt.y - sy);
    } else if (tool === "circle") {
      const rx = (pt.x - sx) / 2;
      const ry = (pt.y - sy) / 2;
      ctx.beginPath();
      ctx.ellipse(sx + rx, sy + ry, Math.abs(rx), Math.abs(ry), 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (tool === "arrow") {
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(pt.x, pt.y);
      const angle = Math.atan2(pt.y - sy, pt.x - sx);
      const head = 12;
      ctx.lineTo(pt.x - head * Math.cos(angle - Math.PI / 6), pt.y - head * Math.sin(angle - Math.PI / 6));
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(pt.x - head * Math.cos(angle + Math.PI / 6), pt.y - head * Math.sin(angle + Math.PI / 6));
      ctx.stroke();
    }
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
    startRef.current = null;
    snapshotRef.current = null;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = theme === "dark" ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)";
    for (let x = 20; x < canvas.width; x += 24) {
      for (let y = 20; y < canvas.height; y += 24) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }
  };

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = "prepforge-whiteboard.png";
    a.click();
  };

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-2">
        <div className="flex items-center gap-1">
          {(
            [
              { id: "pen", icon: PenTool, label: "Pen" },
              { id: "rect", icon: Square, label: "Box" },
              { id: "circle", icon: Circle, label: "Circle" },
              { id: "arrow", icon: MoveRight, label: "Arrow" },
              { id: "eraser", icon: Eraser, label: "Eraser" },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTool(item.id)}
                title={item.label}
                className={cn(
                  "rounded-md p-1.5 transition-colors",
                  tool === item.id
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            );
          })}

          <span className="mx-1 h-4 w-px bg-border" />
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setColor(c);
                if (tool === "eraser") setTool("pen");
              }}
              aria-label={`Color ${c}`}
              className={cn(
                "h-4 w-4 rounded-full border transition-transform",
                color === c ? "scale-125 border-foreground" : "border-border"
              )}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>

        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={handleExportPng} title="Download PNG">
            <Download className="h-3.5 w-3.5" />
          </Button>
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={handleClear} title="Clear board">
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
          {onClose && (
            <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={onClose} title="Close whiteboard">
              <X className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-[260px] p-2 bg-muted/20">
        <canvas
          ref={canvasRef}
          width={960}
          height={640}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className="h-full w-full rounded-lg border border-border touch-none cursor-crosshair"
        />
      </div>

      <div className="border-t border-border bg-muted/30 px-3 py-1.5 text-[10px] text-muted-foreground">
        Sketch System Design diagrams, ECE circuits, Mechanical FBDs, Civil trusses, or UX wireframes — export PNG anytime.
      </div>
    </div>
  );
}
