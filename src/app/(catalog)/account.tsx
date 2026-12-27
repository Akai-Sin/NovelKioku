"use client";
import {
  createContext,
  useContext,
  useCallback,
  useState,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { isReading, type Reading } from "@/lib/reader-sync";
import { parseProfile, type Profile } from "@/lib/admin-profile";
import { validView, type PersonalView } from "@/lib/personal";
import type { Edition, Listing } from "@/lib/story";

type Member = {
  reading?: Reading;
  name: string;
  books: number[];
  loading?: boolean;
  owned?: Listing[];
  profile?: Profile;
  edition?: Edition;
};
type State = Member | "visitor" | "pending" | "disabled" | "guest" | "error";
function parseMember(value: unknown): Member {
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
  return {
    name: value.name,
    books: value.books,
    ...("reading" in value && isReading(value.reading)
      ? { reading: value.reading }
      : {}),
  };
}
const ShelfUpdate = createContext<(previous: Member, next: Member) => void>(
  () => {},
);
const OwnedUpdate = createContext<(name: string, rows: Listing[]) => void>(
  () => {},
);
export const useOwnedUpdate = () => useContext(OwnedUpdate);
function withOwned(previous: State | "returning", next: Member): Member {
  if (typeof previous !== "object" || previous.name !== next.name) return next;
  // Keep the context stable on foreground checks. Still settle login and
  // discard the editor's one-time initial edition on the first shelf read.
  if (
    !previous.loading &&
    !previous.edition &&
    previous.books.length === next.books.length &&
    previous.books.every((id, index) => id === next.books[index])
  )
    return next.reading &&
      (!previous.reading ||
        Object.keys(previous.reading).length !==
          Object.keys(next.reading).length ||
        Object.entries(next.reading).some(
          ([id, row]) => previous.reading?.[id]?.revision !== row.revision,
        ))
      ? { ...previous, reading: next.reading }
      : previous;
  return {
    ...(previous.reading ? { reading: previous.reading } : {}),
    ...next,
    ...(previous.owned ? { owned: previous.owned } : {}),
    ...(previous.profile ? { profile: previous.profile } : {}),
  };
}
const emptyCatalog: Listing[] = [];
const PublicBooks = createContext<Listing[] | null>(emptyCatalog);
export const usePublicBooks = () => useContext(PublicBooks) ?? emptyCatalog;
export const useCatalogUnavailable = () => useContext(PublicBooks) === null;
const ProfileUpdate = createContext<(name: string, value: Profile) => void>(
  () => {},
);
export const useProfileUpdate = () => useContext(ProfileUpdate);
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
    keepalive: data.action === "reading",
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    headers: { "content-type": "application/json", "x-nk-account": "1" },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(
      data.action === "publish" || data.action === "eraseStory" ? 55000 : 20000,
    ),
  });
}
const Lists = createContext<{
  view: PersonalView | undefined;
  merge: (view: PersonalView) => void;
}>({ view: undefined, merge: () => {} });
export const useLists = () => useContext(Lists);
export function AccountProvider({
  personal,
  children,
  stories,
  returning,
  initial,
}: {
  personal: PersonalView | undefined;
  initial: Member | "visitor" | undefined;
  returning: boolean;
  children: ReactNode;
  stories: Listing[] | null;
}) {
  const [view, setView] = useState(personal);
  function merge(next: PersonalView, refresh = false) {
    setView((prev) => {
      if (!prev || prev.reader !== next.reader) return refresh ? next : prev;
      const latest = prev.data.revision >= next.data.revision ? prev : next;
      const reading = next.reading ?? prev.reading;
      return reading && reading !== latest.reading
        ? { ...latest, reading }
        : latest;
    });
  }
  const [member, set] = useState<State | "returning">(
    initial ?? (returning ? "returning" : "pending"),
  );
  const updateProfile = useCallback((name: string, value: Profile) => {
    set((current) => {
      if (typeof current !== "object" || current.name !== name) return current;
      const saved = current.profile;
      if (
        saved?.displayName === value.displayName &&
        saved.avatar === value.avatar &&
        saved.twoFactor === value.twoFactor
      )
        return current;
      return { ...current, profile: value };
    });
  }, []);
  const profileName = typeof member === "object" ? member.name : null;
  const profile = typeof member === "object" ? member.profile : undefined;
  useEffect(() => {
    if (!profileName) return;
    let generation = 0;
    const refreshProfile = () => {
      const requestId = ++generation;
      if (document.visibilityState !== "visible") return;
      void account({ action: "profile" })
        .then(async (response) => {
          if (!response.ok) return;
          const value = parseProfile(await response.json());
          if (requestId === generation) updateProfile(profileName, value);
        })
        .catch(() => undefined);
    };
    if (!profile) refreshProfile();
    document.addEventListener("visibilitychange", refreshProfile);
    return () => {
      generation++;
      document.removeEventListener("visibilitychange", refreshProfile);
    };
  }, [profileName, profile, updateProfile]);
  const updateOwned = useCallback((name: string, owned: Listing[]) => {
    set((current) =>
      typeof current === "object" && current.name === name
        ? { ...current, owned }
        : current,
    );
  }, []);
  function updateShelf(previous: Member, next: Member) {
    set((current) =>
      typeof current === "object" &&
      current.books === previous.books &&
      current.name === next.name
        ? withOwned(current, next)
        : current,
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
        if (result.status === 503) setView(undefined);
        if (result.status === 503)
          return set((previous) =>
            previous === "returning" || typeof previous === "object"
              ? "error"
              : "disabled",
          );
        if (result.status === 401) {
          setView(undefined);
          return set("guest");
        }
        if (!result.ok) throw new Error();
        const body: unknown = await result.json();
        if (!active || requestId !== generation) return;
        if (
          body &&
          typeof body === "object" &&
          "personal" in body &&
          validView(body.personal)
        ) {
          merge(body.personal, true);
          if (body.personal.reader) return set("guest");
        } else setView(undefined);
        const value = parseMember(body);
        if (active && requestId === generation)
          set((previous) => withOwned(previous, value));
      } catch {
        if (active && requestId === generation) {
          setView(undefined);
          set("error");
        }
      }
    }
    // A tab may outlive a session or a sign-out in another tab.
    function refresh() {
      if (document.visibilityState === "visible") void load();
      // Cancel stale reads without unmounting the form or losing a file selection.
      else generation++;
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
          <OwnedUpdate.Provider value={updateOwned}>
            <ProfileUpdate.Provider value={updateProfile}>
              <Context.Provider value={member}>
                <Lists.Provider value={{ view, merge }}>
                  {children}
                </Lists.Provider>
              </Context.Provider>
            </ProfileUpdate.Provider>
          </OwnedUpdate.Provider>
        </ShelfUpdate.Provider>
      </SignedIn.Provider>
    </PublicBooks.Provider>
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
              const next = parseMember(await r.json());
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
