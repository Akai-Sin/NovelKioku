"use client";
import {
  createContext,
  useContext,
  useState,
  useLayoutEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { sizeCookie, validSize } from "./reader-size";

import type { Reading } from "@/lib/reader-sync";
import { books } from "./books";
import { useLists, usePublicBooks, useMember, useReturning } from "./account";
import { ReaderCloud } from "./reader-cloud";

const zero = () => 0;
const Preference = createContext<{
  size: string | undefined;
  cloud: ReaderCloud | undefined;
  waiting: boolean;
  epoch: number;
  save: (value: string) => void;
} | null>(null);

export function ReaderPreference({
  snapshot,
  initial,
  children,
}: {
  snapshot: Reading | undefined;
  initial: string | undefined;
  children: ReactNode;
}) {
  const [guest, setSize] = useState(initial);
  const member = useMember();
  const returning = useReturning();
  const { view } = useLists();
  const catalog = usePublicBooks();
  const reader = view?.reader ?? undefined;
  const remote = reader
    ? view?.reading
    : typeof member === "object"
      ? member.reading
      : undefined;
  const signed =
    !!reader ||
    typeof member === "object" ||
    returning ||
    (member === "error" && !!snapshot);
  const seed = reader ? remote : snapshot;
  const [store, reset] = useState(() => new ReaderCloud(seed ?? {}, reader));
  if (store.reader !== reader) reset(new ReaderCloud(remote ?? {}, reader));
  const cloud = signed && (remote || seed) ? store : undefined;
  const waiting = signed && !cloud;
  const epoch = useSyncExternalStore(store.subscribe, store.snapshot, zero);
  useLayoutEffect(() => {
    if (remote) store.merge(remote);
  }, [remote, store]);
  useLayoutEffect(() => {
    if (view?.scope && cloud)
      cloud.adopt(view.scope, [
        ...books.map((b) => Number(b.id)),
        ...catalog.map((b) => b.id),
      ]);
  }, [view?.scope, cloud, catalog]);
  useLayoutEffect(() => {
    if (!cloud) return;
    const flush = () => {
      if (document.hidden) cloud.flush();
    };
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("pagehide", cloud.flush);
    return () => {
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("pagehide", cloud.flush);
      cloud.cancel();
    };
  }, [cloud]);
  const size = signed ? cloud?.size() : guest;
  function save(value: string) {
    if (!validSize(value)) return;
    if (cloud) return cloud.write(0, value);
    if (waiting) return;
    setSize(value);
    try {
      const secure = location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${sizeCookie}=${value}; Path=/; Max-Age=34560000; SameSite=Lax${secure}`;
    } catch {
      // Keep the current selection even when the browser blocks cookies.
    }
  }
  return (
    <Preference.Provider value={{ size, save, cloud, waiting, epoch }}>
      {children}
    </Preference.Provider>
  );
}

export function useReaderPreference() {
  const preference = useContext(Preference);
  if (!preference) throw new Error("Missing reader preference provider");
  return preference;
}
