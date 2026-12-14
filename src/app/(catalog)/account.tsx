"use client";
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import type { Listing } from "@/lib/story";
import { Destination } from "./destination";
type Member = {
  name: string;
  books: number[];
  loading?: boolean;
  owned?: Listing[];
};
type State = Member | "pending" | "disabled" | "guest" | "error";
async function readMember(response: Response): Promise<Member> {
  const value: unknown = await response.json();
  if (
    !value ||
    typeof value !== "object" ||
    !("name" in value) ||
    typeof value.name !== "string" ||
    !("books" in value) ||
    !Array.isArray(value.books) ||
    !value.books.every(Number.isInteger)
  )
    throw new Error("INVALID_SHELF");
  return { name: value.name, books: value.books };
}
const ShelfUpdate = createContext<(previous: Member, next: Member) => void>(
  () => {},
);
const PublicBooks = createContext<Listing[]>([]);
export const usePublicBooks = () => useContext(PublicBooks);
const SignedIn = createContext<(name: string) => void>(() => {});
export const useSignedIn = () => useContext(SignedIn);
// Only presentation may distinguish a returning visitor from a pending guest.
const Context = createContext<State | "returning">("pending");
export function useReturning() {
  return useContext(Context) === "returning";
}
export function useMember() {
  const state = useContext(Context);
  return state === "returning" ? "pending" : state;
}
export async function account(data: Record<string, unknown>) {
  return fetch("/api/account", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    headers: { "content-type": "application/json", "x-nk-account": "1" },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(data.action === "publish" ? 55000 : 20000),
  });
}
export function AccountProvider({
  children,
  stories,
  returning,
  initial,
}: {
  initial: Member | undefined;
  returning: boolean;
  children: ReactNode;
  stories: Listing[];
}) {
  const [member, set] = useState<State | "returning">(
    initial ?? (returning ? "returning" : "pending"),
  );
  function updateShelf(previous: Member, next: Member) {
    set((current) =>
      current === previous && current.name === next.name ? next : current,
    );
  }
  const reload = useRef<(() => Promise<void>) | null>(null);
  function signedIn(name: string) {
    // Login has set the HttpOnly cookie. Private data still requires a live session.
    set({ name, books: [], loading: true });
    void reload.current?.();
  }
  useEffect(() => {
    let active = true;
    let generation = 0;
    async function load() {
      const requestId = ++generation;
      try {
        const result = await account({ action: "list" });
        if (!active || requestId !== generation) return;
        if (result.status === 503)
          return set((previous) =>
            previous === "returning" || typeof previous === "object"
              ? "error"
              : "disabled",
          );
        if (result.status === 401) return set("guest");
        if (!result.ok) throw new Error();
        const value = await readMember(result);
        if (active && requestId === generation) set(value);
      } catch {
        if (active && requestId === generation) set("error");
      }
    }
    // A tab may outlive a session or a sign-out in another tab.
    function refresh() {
      if (document.visibilityState === "visible") void load();
      else {
        generation++;
        set((previous) =>
          typeof previous === "object" ? "returning" : previous,
        );
      }
    }
    const timer = window.setInterval(
      () => {
        if (document.visibilityState === "visible") void load();
      },
      15 * 60 * 1000,
    );
    document.addEventListener("visibilitychange", refresh);
    function reset(e: PageTransitionEvent) {
      if (e.persisted) location.reload();
    }
    reload.current = load;
    void load();
    window.addEventListener("pageshow", reset);
    return () => {
      reload.current = null;
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", reset);
    };
  }, []);
  return (
    <PublicBooks.Provider value={stories}>
      <SignedIn.Provider value={signedIn}>
        <ShelfUpdate.Provider value={updateShelf}>
          <Context.Provider value={member}>{children}</Context.Provider>
        </ShelfUpdate.Provider>
      </SignedIn.Provider>
    </PublicBooks.Provider>
  );
}
export function AccountLink({ current }: { current: boolean }) {
  const member = useContext(Context);
  return (
    <Destination href="/login" className="btn" current={current}>
      {member === "returning" || typeof member === "object"
        ? "Akai Sin"
        : "Đăng nhập"}
    </Destination>
  );
}
export function ShelfControl({ book }: { book: number }) {
  const member = useMember();
  const update = useContext(ShelfUpdate);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  if (typeof member !== "object" || member.loading) return null;
  const added = member.books.includes(book);
  return (
    <>
      <button
        className="control"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const r = await account({ action: added ? "remove" : "add", book });
            if (r.ok) {
              const next = await readMember(r);
              if (
                next.name !== member.name ||
                next.books.includes(book) === added
              )
                throw new Error();
              update(member, next);
              setBusy(false);
              setError(false);
              return;
            }
          } catch {}
          setBusy(false);
          setError(true);
        }}
      >
        {added ? "Bỏ khỏi thư viện" : "Thêm vào thư viện"}
      </button>
      {error && (
        <span role="alert">
          Chưa thể cập nhật. Hãy tải lại và kiểm tra phiên đăng nhập.
        </span>
      )}
    </>
  );
}
