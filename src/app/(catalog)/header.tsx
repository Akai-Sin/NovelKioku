"use client";
import { useMember, usePublicBooks, useReturning } from "./account";
import type { Profile } from "@/lib/admin-profile";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import logo from "../art/logo.png";
import { books, searchKey } from "./books";
import { Destination } from "./destination";

export function Header({
  fallback,
}: {
  fallback: Pick<Profile, "displayName" | "avatar"> | undefined;
}) {
  const member = useMember();
  const admin = typeof member === "object";
  const returning = useReturning();
  const userMenu = useRef<HTMLDetailsElement>(null);
  const portrait = admin ? (member.profile ?? fallback) : fallback;
  const label = portrait?.displayName ?? "Akai Sin";
  const path = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  const search = useRef<HTMLFormElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const key = searchKey(query);
  const matches = [...usePublicBooks(), ...books].filter((book) =>
    searchKey(book.title).includes(key),
  );
  useEffect(() => {
    function dismiss(event: Event) {
      if (!(event.target instanceof Node)) return;
      if (menu.current && !menu.current.contains(event.target))
        menu.current.open = false;
      if (userMenu.current && !userMenu.current.contains(event.target))
        userMenu.current.open = false;
      if (!search.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, []);
  return (
    <header>
      <nav
        aria-label="Điều hướng chính"
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          if (menu.current?.open) {
            menu.current.open = false;
            menu.current.querySelector("summary")?.focus();
          }
          if (userMenu.current?.open) {
            userMenu.current.open = false;
            userMenu.current.querySelector("summary")?.focus();
          }
          if (open) {
            event.preventDefault();
            search.current?.querySelector("input")?.focus();
            setOpen(false);
          }
        }}
      >
        <details
          ref={menu}
          onClick={(event) => {
            if (event.target instanceof Element && event.target.closest("a"))
              event.currentTarget.open = false;
          }}
        >
          <summary aria-label="Menu">
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M3 5h18M3 12h18M3 19h18" />
            </svg>
            <span>Menu</span>
          </summary>
          <div>
            <Destination href="/library" current={path === "/library"}>
              Thư viện
            </Destination>
            {admin && (
              <Destination
                href="/import-novel"
                current={
                  path === "/import-novel" || path === "/import-novel/draft"
                }
              >
                Đăng truyện
              </Destination>
            )}
          </div>
        </details>
        <Destination href="/" className="brand" current={path === "/"}>
          <Image
            src={logo}
            loading="eager"
            fetchPriority="high"
            decoding="sync"
            width={42}
            height={42}
            alt=""
            unoptimized
          />
          NovelKioku
        </Destination>
        <form
          role="search"
          ref={search}
          onClick={(event) => {
            if (event.target instanceof Element && event.target.closest("a")) {
              setOpen(false);
              setQuery("");
            }
          }}
          onSubmit={(event) => {
            event.preventDefault();
            if (key) search.current?.querySelector("a")?.click();
          }}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <circle cx="10" cy="10" r="7" />
            <path d="M15 15l6 6" />
          </svg>
          <input
            type="search"
            placeholder="Tìm tên truyện…"
            aria-label="Tìm tên truyện"
            autoComplete="off"
            maxLength={150}
            value={query}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
          />
          {key && open && (
            <div id="matches">
              <span
                role="status"
                className={matches.length ? "sr-only" : "block p-3"}
              >
                {matches.length
                  ? matches.length + " kết quả"
                  : "Không tìm thấy truyện phù hợp."}
              </span>
              {matches.map((book) => (
                <Destination key={book.id} href={"/novel/" + book.id}>
                  {book.title}
                </Destination>
              ))}
            </div>
          )}
        </form>
        {admin || returning ? (
          <details
            className="user-menu"
            ref={userMenu}
            onClick={(event) => {
              if (event.target instanceof Element && event.target.closest("a"))
                event.currentTarget.open = false;
            }}
          >
            <summary aria-label={`Menu tài khoản · ${label}`} title={label}>
              <span className="display-name">{portrait?.displayName}</span>
              <span className="menu-avatar" aria-hidden="true">
                {portrait?.avatar ? (
                  <Image
                    src={portrait.avatar}
                    width={40}
                    height={40}
                    alt=""
                    unoptimized
                    loading="eager"
                    decoding="sync"
                  />
                ) : (
                  label.slice(0, 1).toUpperCase()
                )}
              </span>
            </summary>
            <div>
              <Destination href="/account" current={path === "/account"}>
                Tài khoản
              </Destination>
              <Destination href="/setting" current={path === "/setting"}>
                Cài đặt
              </Destination>
            </div>
          </details>
        ) : (
          <Destination
            className="btn"
            href="/login"
            current={path === "/login"}
          >
            Đăng nhập
          </Destination>
        )}
      </nav>
    </header>
  );
}
