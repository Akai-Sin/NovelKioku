"use client";
import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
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

export function ReadingLinks({ root, keys }: { root: string; keys: number[] }) {
  const chapter = useSyncExternalStore(
    subscribe,
    () => {
      const mark = loadMark(root);
      if (!mark) return 0;
      if (keys[mark.chapter - 1] === mark.key) return mark.chapter;
      const index = keys.indexOf(mark.key);
      return index >= 0 && keys.lastIndexOf(mark.key) === index ? index + 1 : 0;
    },
    () => 0,
  );
  useLayoutEffect(() => {
    const init = document.getElementById("nk-reading-init");
    const mark = loadMark(root);
    if (chapter || !mark || !keys.includes(mark.key))
      init?.removeAttribute("data-resume");
    return () => init?.removeAttribute("data-resume");
  }, [chapter, root, keys]);
  return (
    <>
      <Destination
        className="btn"
        href={root + "/chapter/1"}
        onFollow={() => storeMark(root, null)}
      >
        Đọc từ đầu
      </Destination>
      {chapter > 0 ? (
        <Destination className="btn" href={root + "/chapter/" + chapter}>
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
  useLayoutEffect(() => {
    const body = ref.current;
    if (!body) return;
    const saved = loadMark(root);
    const mark = saved?.key === key ? saved : null;
    const path = location.pathname;
    history.scrollRestoration = "manual";
    let frame = 0;
    let dirty = false;
    function flush() {
      cancelAnimationFrame(frame);
      frame = 0;
      if (!dirty || !body?.isConnected || location.pathname !== path) return;
      dirty = false;
      storeMark(root, capture(body, chapter, key));
    }
    function scroll() {
      if (document.hidden || location.pathname !== path) return;
      dirty = true;
      if (!frame) frame = requestAnimationFrame(flush);
    }
    function visibility() {
      if (document.hidden) flush();
    }
    function activate() {
      if (document.hidden) return;
      if (!body) return;
      const init = document.getElementById("nk-reading-init");
      if (init?.dataset.restored !== path) restore(body, mark);
      init?.removeAttribute("data-restored");
      init?.removeAttribute("data-restore");
      dirty = true;
      flush();
      window.addEventListener("scroll", scroll, { passive: true });
      document.removeEventListener("visibilitychange", activate);
    }
    if (document.hidden)
      document.addEventListener("visibilitychange", activate);
    else activate();
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      history.scrollRestoration = "auto";
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", activate);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [root, chapter, key]);
  return ref;
}
