"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

// Full document navigation lets the editor guard unsaved drafts on every exit.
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
  if (
    (href === "/library" || href === "/login") &&
    path !== "/import-novel" &&
    !path.endsWith("/studio")
  ) {
    return (
      <Link
        href={href}
        prefetch={false}
        className={className}
        aria-current={current ? "page" : undefined}
        onNavigate={(event) => {
          if (path !== "/login" && path !== "/library") return;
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
