"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

type Theme = "dark" | "light";
export type ColorPalette = "emerald" | "ocean" | "sunset" | "violet" | "rose";

export const COLOR_PALETTES: {
  id: ColorPalette;
  label: string;
  swatch: string;
}[] = [
  { id: "emerald", label: "Aurora Emerald", swatch: "#10b981" },
  { id: "ocean", label: "Ocean Slate", swatch: "#0ea5e9" },
  { id: "sunset", label: "Sunset Amber", swatch: "#f59e0b" },
  { id: "violet", label: "Royal Violet", swatch: "#8b5cf6" },
  { id: "rose", label: "Rose Graphite", swatch: "#f43f5e" },
];

interface ThemeContextValue {
  theme: Theme;
  palette: ColorPalette;
  toggleTheme: () => void;
  setPalette: (palette: ColorPalette) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "dark",
  palette: "emerald",
  toggleTheme: () => {},
  setPalette: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>("dark");
  const [palette, setPaletteState] = useState<ColorPalette>("emerald");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const storedTheme = window.localStorage.getItem("prepforge-theme") as Theme | null;
    const preferredTheme: Theme =
      storedTheme === "light" || storedTheme === "dark" ? storedTheme : "dark";

    const storedPalette = window.localStorage.getItem(
      "prepforge-palette"
    ) as ColorPalette | null;
    const validPalettes = COLOR_PALETTES.map((p) => p.id);
    const preferredPalette: ColorPalette =
      storedPalette && validPalettes.includes(storedPalette)
        ? storedPalette
        : "emerald";

    setTheme(preferredTheme);
    setPaletteState(preferredPalette);
    document.documentElement.classList.toggle("dark", preferredTheme === "dark");
    document.documentElement.setAttribute("data-palette", preferredPalette);
    setMounted(true);
  }, []);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next: Theme = prev === "dark" ? "light" : "dark";
      document.documentElement.classList.toggle("dark", next === "dark");
      window.localStorage.setItem("prepforge-theme", next);
      return next;
    });
  };

  const setPalette = (next: ColorPalette) => {
    setPaletteState(next);
    document.documentElement.setAttribute("data-palette", next);
    window.localStorage.setItem("prepforge-palette", next);
  };

  return (
    <ThemeContext.Provider value={{ theme, palette, toggleTheme, setPalette }}>
      <div className={mounted ? "" : "dark"}>{children}</div>
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
