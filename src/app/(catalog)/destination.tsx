"use client";
import { localRoute } from "./local-route";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

// Keep editors on their own document so browser Back also guards unsaved drafts.
function editor(path: string) {
  return (
    path === "/import-novel" ||
    (path.startsWith("/novel/") && path.endsWith("/studio"))
  );
}
export function followLocal(href: string, replace = false) {
  if (new URL(href, window.location.href).href !== window.location.href) {
    if (replace) window.history.replaceState(null, "", href);
    else window.history.pushState(null, "", href);
  }
  window.scrollTo(0, 0);
  document.getElementById("content")?.focus({ preventScroll: true });
}

export function Destination({
  href,
  children,
  className,
  current,
  onFollow,
}: {
  href: string;
  children: ReactNode;
  className?: string;
  current?: boolean;
  onFollow?: () => void;
}) {
  const path = usePathname();
  if (!editor(path) && !editor(href)) {
    return (
      <Link
        href={href}
        prefetch={false}
        scroll={!href.includes("/chapter/")}
        className={className}
        aria-current={current ? "page" : undefined}
        onNavigate={(event) => {
          onFollow?.();
          const target = new URL(href, window.location.href);
          if (
            target.origin !== window.location.origin ||
            !localRoute(path) ||
            !localRoute(target.pathname)
          )
            return;
          event.preventDefault();
          followLocal(href);
        }}
      >
        {children}
      </Link>
    );
  }
  return (
    <a
      href={href}
      className={className}
      aria-current={current ? "page" : undefined}
    >
      {children}
    </a>
  );
}
