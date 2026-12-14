"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

// Keep editors on their own document so browser Back also guards unsaved drafts.
function editor(path: string) {
  return path === "/import-novel" || path.endsWith("/studio");
}
function accountPage(path: string) {
  return path === "/login" || path === "/library";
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
          if (!accountPage(path) || !accountPage(href)) return;
          event.preventDefault();
          if (path !== href) window.history.pushState(null, "", href);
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
