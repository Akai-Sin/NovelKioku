"use client";
import { createContext, useContext, useState, type ReactNode } from "react";
import { sizeCookie, validSize } from "./reader-size";

const Preference = createContext<{
  size: string | undefined;
  save: (value: string) => void;
} | null>(null);

export function ReaderPreference({
  initial,
  children,
}: {
  initial: string | undefined;
  children: ReactNode;
}) {
  const [size, setSize] = useState(initial);
  function save(value: string) {
    if (!validSize(value)) return;
    setSize(value);
    try {
      const secure = location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${sizeCookie}=${value}; Path=/; Max-Age=34560000; SameSite=Lax${secure}`;
    } catch {
      // Keep the current selection even when the browser blocks cookies.
    }
  }
  return (
    <Preference.Provider value={{ size, save }}>{children}</Preference.Provider>
  );
}

export function useReaderPreference() {
  const preference = useContext(Preference);
  if (!preference) throw new Error("Missing reader preference provider");
  return preference;
}
