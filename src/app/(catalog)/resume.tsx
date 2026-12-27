"use client";
import {
  createContext,
  useContext,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import { useLists } from "./account";
import { useReaderPreference } from "./reader-preference";
import { Destination } from "./destination";
import { capture, loadMark, restore, storeMark } from "./reading-position";

function subscribe(update: () => void) {
  window.addEventListener("storage", update);
  window.addEventListener("pageshow", update);
  return () => {
    window.removeEventListener("storage", update);
    window.removeEventListener("pageshow", update);
  };
}

const CurrentChapter = createContext(0);

export function ReadingProgress({
  root,
  keys,
  children,
}: {
  root: string;
  keys: number[];
  children: ReactNode;
}) {
  const { cloud, waiting } = useReaderPreference();
  const personalRoot = (useLists().view?.scope ?? "") + root;
  const book = Number(root.split("/")[2]);
  function current(server = false) {
    const mark = cloud
      ? cloud.mark(book)
      : waiting || server
        ? null
        : loadMark(personalRoot);
    if (!mark) return 0;
    if (keys[mark.chapter - 1] === mark.key) return mark.chapter;
    const index = keys.indexOf(mark.key);
    return index >= 0 && keys.lastIndexOf(mark.key) === index ? index + 1 : 0;
  }
  const chapter = useSyncExternalStore(
    subscribe,
    () => current(),
    () => current(true),
  );
  useLayoutEffect(() => {
    const init = document.getElementById("nk-reading-init");
    const mark = cloud || waiting ? null : loadMark(personalRoot);
    if (chapter || !mark || !keys.includes(mark.key))
      init?.removeAttribute("data-resume");
    return () => init?.removeAttribute("data-resume");
  }, [chapter, personalRoot, keys, cloud, waiting]);
  return (
    <CurrentChapter.Provider value={chapter}>
      {children}
    </CurrentChapter.Provider>
  );
}

export function ChapterNumber({ number }: { number: number }) {
  const current = useContext(CurrentChapter) === number;
  return (
    <small
      className="chapter-number"
      aria-current={current ? "location" : undefined}
    >
      Chương {number}
    </small>
  );
}

export function ReadingLinks({
  root,
  keys,
}: {
  root: string;
  keys?: number[];
}) {
  const chapter = useContext(CurrentChapter);
  const { cloud, waiting } = useReaderPreference();
  const personalRoot = (useLists().view?.scope ?? "") + root;
  const book = Number(root.split("/")[2]);
  return (
    <>
      <Destination
        className="btn"
        href={root + "/chapter/1"}
        onFollow={() =>
          cloud
            ? cloud.restart(book)
            : !waiting && storeMark(personalRoot, null)
        }
      >
        Đọc từ đầu
      </Destination>
      {chapter > 0 ? (
        <Destination
          className="btn"
          href={
            root +
            "/chapter/" +
            chapter +
            (keys ? "?cid=" + keys[chapter - 1] : "")
          }
        >
          Đọc tiếp · Chương {chapter}
        </Destination>
      ) : (
        <span className="btn resume-space" aria-hidden="true">
          Đọc tiếp · Chương 1
        </span>
      )}
    </>
  );
}

export function useReadingPosition(root: string, chapter: number, key: number) {
  const ref = useRef<HTMLDivElement>(null);
  const { cloud, waiting, epoch } = useReaderPreference();
  const previous = useRef("");
  const personalRoot = (useLists().view?.scope ?? "") + root;
  const book = Number(root.split("/")[2]);
  useLayoutEffect(() => {
    const body = ref.current;
    if (!body || waiting) return;
    const identity =
      personalRoot +
      "/" +
      chapter +
      "/" +
      key +
      (cloud ? "/account" : "/guest");
    const entering = previous.current !== identity;
    previous.current = identity;
    const restart = cloud?.consumeRestart(book);
    const saved = cloud
      ? restart
        ? null
        : (cloud.mark(book) ??
          (cloud.reader && !cloud.removed(book)
            ? loadMark(personalRoot)
            : null))
      : loadMark(personalRoot);
    const mark = saved?.key === key ? saved : null;
    const path = location.pathname;
    history.scrollRestoration = "manual";
    let frame = 0;
    let dirty = false;
    let restoredY = -1;
    // A tab showing an old chapter must not undo a deletion on visibility or scroll.
    let guestSaved = !!saved;
    const removed = !entering && !restart && cloud?.removed(book);
    function flush() {
      cancelAnimationFrame(frame);
      frame = 0;
      if (!dirty || !body?.isConnected || location.pathname !== path) return;
      dirty = false;
      if (removed || (!cloud && guestSaved && !loadMark(personalRoot))) return;
      const value = capture(body, chapter, key);
      value.readAt = Date.now();
      value.end =
        value.y > 0 &&
        window.scrollY + window.innerHeight >=
          document.documentElement.scrollHeight - 1
          ? 1
          : 0;
      if (cloud) cloud.write(book, value);
      else {
        storeMark(personalRoot, value);
        guestSaved = true;
      }
    }
    function scroll() {
      if (
        document.hidden ||
        location.pathname !== path ||
        window.scrollY === restoredY
      )
        return;
      restoredY = -1;
      dirty = true;
      if (!frame) frame = requestAnimationFrame(flush);
    }
    function visibility() {
      if (document.hidden) {
        flush();
        cloud?.flush();
      }
    }
    function activate() {
      if (document.hidden) return;
      if (!body) return;
      const init = document.getElementById("nk-reading-init");
      if (init?.dataset.restored !== path && (entering || mark || restart))
        restore(body, mark);
      restoredY = window.scrollY;
      init?.removeAttribute("data-restored");
      init?.removeAttribute("data-restore");
      // Reopening updates recency without rewriting the saved text anchor
      // just because this device has a different viewport.
      if (entering && mark && !restart) {
        const touched = {
          ...mark,
          chapter,
          readAt: Date.now(),
          end: mark.end ?? 0,
        };
        if (cloud) cloud.write(book, touched);
        else storeMark(personalRoot, touched);
      } else {
        dirty = entering || !!restart;
        flush();
      }
      window.addEventListener("scroll", scroll, { passive: true });
      document.removeEventListener("visibilitychange", activate);
    }
    if (document.hidden)
      document.addEventListener("visibilitychange", activate);
    else activate();
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      cloud?.flush();
      history.scrollRestoration = "auto";
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", activate);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [personalRoot, chapter, key, cloud, waiting, book, epoch]);
  return ref;
}
