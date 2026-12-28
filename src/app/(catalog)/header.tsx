"use client";
import { useLists, useMember, usePublicBooks, useReturning } from "./account";
import type { Profile } from "@/lib/admin-profile";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import logo from "../art/logo.png";
import { genreKey, uniqueGenres, statuses } from "@/lib/story";
import { books, searchKey } from "./books";
import { Destination } from "./destination";

export function Header({
  fallback,
}: {
  fallback: Pick<Profile, "displayName" | "avatar"> | undefined;
}) {
  const member = useMember();
  const { view } = useLists();
  const reader = view?.reader;
  const unread = view?.notices?.reduce((sum, n) => sum + n.count, 0) ?? 0;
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
  const [advanced, toggle] = useState(false);
  const [genre, setGenre] = useState("");
  const [status, setStatus] = useState("");
  const [sort, order] = useState("");
  function clearFilters() {
    setGenre("");
    setStatus("");
    order("");
  }
  const key = searchKey(query);
  const published = usePublicBooks();
  const genres = uniqueGenres(
    published.flatMap((b) => b.discovery?.genres ?? []),
  ).sort((a, b) => a.localeCompare(b, "vi"));
  const library = [...published, ...books];
  const count = (book: (typeof library)[number]) =>
    "count" in book ? book.count : book.chapters.length;
  const matches = library.filter((book) => {
    const info = book.discovery;
    return (
      (!genre || info?.genres.some((g) => genreKey(g) === genreKey(genre))) &&
      (!status || (info?.status || "Chưa cập nhật") === status) &&
      (!key ||
        searchKey(book.title).includes(key) ||
        searchKey(info?.writer ?? "").includes(key))
    );
  });
  if (sort === "name")
    matches.sort((a, b) => a.title.localeCompare(b.title, "vi"));
  if (sort === "many" || sort === "few")
    matches.sort((a, b) => (count(a) - count(b)) * (sort === "many" ? -1 : 1));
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
            <Destination href="/favorite" current={path === "/favorite"}>
              Yêu thích
              {unread > 0 && (
                <span
                  className="notice-badge"
                  aria-label={unread + " chương mới"}
                >
                  {unread}
                </span>
              )}
            </Destination>
            <Destination
              href="/collection"
              current={
                path === "/collection" || path.startsWith("/collection/")
              }
            >
              Bộ sưu tập
            </Destination>
            <Destination href="/history" current={path === "/history"}>
              Lịch sử đọc
            </Destination>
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
          <span>NovelKioku</span>
        </Destination>
        <form
          role="search"
          ref={search}
          onClick={(event) => {
            if (event.target instanceof Element && event.target.closest("a")) {
              setOpen(false);
              setQuery("");
              clearFilters();
              toggle(false);
            }
          }}
          onSubmit={(event) => {
            event.preventDefault();
            if (key || advanced) search.current?.querySelector("a")?.click();
          }}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <circle cx="10" cy="10" r="7" />
            <path d="M15 15l6 6" />
          </svg>
          <input
            type="search"
            placeholder="Tìm truyện, tác giả…"
            aria-label="Tìm tên truyện hoặc tác giả"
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
          <button
            className="filter-trigger"
            type="button"
            aria-label="Tìm kiếm nâng cao"
            aria-expanded={advanced && open}
            onClick={() => {
              if (advanced && open) {
                toggle(false);
                clearFilters();
                setOpen(!!key);
              } else {
                toggle(true);
                setOpen(true);
              }
            }}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M3 6h4m4 0h10M3 12h10m4 0h4M3 18h6m4 0h8" />
              <circle cx="9" cy="6" r="2" />
              <circle cx="15" cy="12" r="2" />
              <circle cx="11" cy="18" r="2" />
            </svg>
          </button>
          {(key || advanced) && open && (
            <div id="matches">
              {advanced && (
                <div className="filters">
                  <div className="line">
                    <strong>Tìm kiếm nâng cao</strong>
                    <button
                      type="button"
                      onClick={() => {
                        clearFilters();
                        setQuery("");
                      }}
                    >
                      Đặt lại
                    </button>
                  </div>
                  <select
                    aria-label="Lọc thể loại"
                    value={genre}
                    onChange={(e) => setGenre(e.target.value)}
                  >
                    <option value="">Tất cả thể loại</option>
                    {genres.map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                  </select>
                  <select
                    aria-label="Lọc trạng thái"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    <option value="">Tất cả trạng thái</option>
                    {[...statuses, "Chưa cập nhật"].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                  <select
                    aria-label="Sắp xếp kết quả"
                    value={sort}
                    onChange={(e) => order(e.target.value)}
                  >
                    <option value="">Thứ tự mặc định</option>
                    <option value="name">Tên truyện A–Z</option>
                    <option value="many">Nhiều chương nhất</option>
                    <option value="few">Ít chương nhất</option>
                  </select>
                </div>
              )}
              <span
                role="status"
                className={
                  matches.length && !advanced ? "sr-only" : "block p-3"
                }
              >
                {matches.length
                  ? matches.length + " kết quả"
                  : "Không tìm thấy truyện phù hợp."}
              </span>
              {matches.map((book) => (
                <Destination key={book.id} href={"/novel/" + book.id}>
                  {book.title}
                  {advanced && (
                    <small>
                      {[
                        book.discovery?.writer,
                        book.discovery?.status || "Chưa cập nhật",
                        count(book) + " chương",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  )}
                </Destination>
              ))}
            </div>
          )}
        </form>
        {reader ? (
          <Destination className="btn reader-profile" href="/login">
            {reader}
          </Destination>
        ) : admin || returning ? (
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
