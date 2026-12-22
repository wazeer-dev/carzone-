"use client";

import React, { createContext, useContext } from "react";

export type PanelTheme = "dark" | "light";

const ThemeContext = createContext<PanelTheme>("dark");

export function PanelThemeProvider({
  theme,
  children,
}: {
  theme: PanelTheme;
  children: React.ReactNode;
}) {
  return (
    <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>
  );
}

export function usePanelTheme(): PanelTheme {
  return useContext(ThemeContext);
}

