"use client";
import { localRoute } from "./local-route";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

// Keep editors on their own document so browser Back also guards unsaved drafts.
function editor(path: string) {
  return path === "/import-novel" || path.endsWith("/studio");
}
export function Destination({
  href,
  children,
  className,
  current,
}: {
  href: string;
  children: ReactNode;
  className?: string;
  current?: boolean;
}) {
  const path = usePathname();
  if (!editor(path) && !editor(href)) {
    return (
      <Link
        href={href}
        prefetch={false}
        className={className}
        aria-current={current ? "page" : undefined}
        onNavigate={(event) => {
          const target = new URL(href, window.location.href);
          if (
            target.origin !== window.location.origin ||
            !localRoute(path) ||
            !localRoute(target.pathname)
          )
            return;
          event.preventDefault();
          if (target.href !== window.location.href)
            window.history.pushState(null, "", href);
          window.scrollTo(0, 0);
          document.getElementById("content")?.focus({ preventScroll: true });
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
