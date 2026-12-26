"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

interface VoiceInputButtonProps {
  disabled?: boolean;
  onTranscript: (finalText: string) => void;
  onListeningChange?: (listening: boolean) => void;
  onError?: (message: string) => void;
}

export function VoiceInputButton({
  disabled,
  onTranscript,
  onListeningChange,
  onError,
}: VoiceInputButtonProps) {
  const [supported, setSupported] = useState(true);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    const SpeechRec =
      typeof window !== "undefined"
        ? window.SpeechRecognition || window.webkitSpeechRecognition
        : undefined;
    if (!SpeechRec) {
      setSupported(false);
      return;
    }

    const recognition = new SpeechRec();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-IN";

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let finalized = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result.isFinal) {
          finalized += `${result[0].transcript} `;
        }
      }
      if (finalized.trim()) {
        onTranscript(finalized.trim());
      }
    };

    recognition.onerror = (event: { error: string }) => {
      setListening(false);
      onListeningChange?.(false);
      if (event.error !== "aborted" && event.error !== "no-speech") {
        onError?.(`Microphone error: ${event.error}`);
      }
    };

    recognition.onend = () => {
      setListening(false);
      onListeningChange?.(false);
    };

    recognitionRef.current = recognition;

    return () => {
      try {
        recognition.stop();
      } catch {
        // Ignore teardown errors
      }
    };
  }, [onTranscript, onListeningChange, onError]);

  const toggleListening = () => {
    const rec = recognitionRef.current;
    if (!rec) {
      onError?.("Web Speech API is not supported in this browser. Try Chrome or Edge.");
      return;
    }

    if (listening) {
      rec.stop();
      setListening(false);
      onListeningChange?.(false);
    } else {
      try {
        rec.start();
        setListening(true);
        onListeningChange?.(true);
      } catch (err) {
        onError?.(
          err instanceof Error ? err.message : "Could not start voice recognition."
        );
      }
    }
  };

  return (
    <Button
      type="button"
      variant={listening ? "destructive" : "outline"}
      size="icon"
      disabled={disabled || !supported}
      onClick={toggleListening}
      className={cn(
        "h-10 w-10 shrink-0 transition-all",
        listening && "ring-4 ring-rose-500/25 animate-pulse"
      )}
      title={
        !supported
          ? "Voice recognition unavailable in this browser"
          : listening
          ? "Stop recording"
          : "Speak your answer (Web Speech API)"
      }
      aria-label={listening ? "Stop voice recording" : "Start voice recording"}
    >
      {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
    </Button>
  );
}
