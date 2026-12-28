"use client";
import { useRef, useState } from "react";
import { collectionKey, toggleId, type Personal } from "@/lib/personal";
import { usePersonal } from "./personal-store";
import { books } from "./books";
import { usePublicBooks } from "./account";
import { Cover } from "./shelves";
import { Destination, followLocal } from "./destination";
import { collectionPath, localRoute } from "./local-route";
import { useRouter } from "next/navigation";

function Create({ book, name }: { book?: number; name?: string }) {
  const { data, save, busy, error } = usePersonal();
  const router = useRouter();
  const [input, set] = useState(name ?? "");
  const title = input.trim();
  const duplicate = data.collections.some(
    (c) => c.name !== name && collectionKey(c.name) === collectionKey(title),
  );
  return (
    <form
      className="create-set"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!title || duplicate) return;
        const collections = name
          ? data.collections.map((c) =>
              c.name === name ? { ...c, name: title } : c,
            )
          : [{ name: title, books: book ? [book] : [] }, ...data.collections];
        const form = e.currentTarget;
        if (!(await save({ ...data, collections })) || !form.isConnected)
          return;
        const href = collectionPath(title);
        form.closest("dialog")?.close();
        if (localRoute(window.location.pathname)) followLocal(href, !!name);
        else router.push(href);
      }}
    >
      <input
        aria-label={name ? "Đổi tên bộ sưu tập" : "Tên bộ sưu tập"}
        maxLength={80}
        placeholder="Tên bộ sưu tập"
        value={input}
        onChange={(e) => set(e.target.value)}
      />
      <button
        className="control"
        disabled={busy || !title || duplicate || title === name}
      >
        {name ? "Đổi tên" : "Tạo mới"}
      </button>
      {error && <small role="alert">{error}</small>}
      {duplicate && <small role="alert">Tên bộ sưu tập đã có.</small>}
    </form>
  );
}
function toggleCollection(data: Personal, name: string, book: number) {
  return {
    ...data,
    collections: data.collections.map((c) =>
      c.name === name ? { ...c, books: toggleId(c.books, book) } : c,
    ),
  };
}
export function PersonalActions({ book }: { book: number }) {
  const { data, save, busy, error, ready } = usePersonal();
  const favorite = data.favorites.includes(book);
  const ref = useRef<HTMLDialogElement>(null);
  if (!ready) return null;
  return (
    <>
      <button
        type="button"
        className="control favorite-action"
        aria-pressed={favorite}
        disabled={!ready || busy}
        onClick={() =>
          void save({ ...data, favorites: toggleId(data.favorites, book) })
        }
      >
        <span aria-hidden="true">{favorite ? "♥" : "♡"}</span> Yêu thích
      </button>
      <button
        type="button"
        className="control"
        disabled={!ready}
        onClick={() => ref.current?.showModal()}
      >
        Bộ sưu tập
      </button>
      {error && <span role="alert">{error}</span>}
      <dialog className="set-dialog" ref={ref} aria-label="Bộ sưu tập">
        <div className="line">
          <h2>Bộ sưu tập</h2>
          <button
            type="button"
            className="control"
            onClick={() => ref.current?.close()}
          >
            Đóng
          </button>
        </div>
        <Create book={book} />
        {error && <p role="alert">{error}</p>}
        {data.collections.map((c) => (
          <label key={c.name}>
            <input
              type="checkbox"
              checked={c.books.includes(book)}
              disabled={busy}
              onChange={() => void save(toggleCollection(data, c.name, book))}
            />
            {c.name}
          </label>
        ))}
        <Destination href="/collection" className="back">
          Quản lý bộ sưu tập →
        </Destination>
      </dialog>
    </>
  );
}

function PersonalList({ ids, name }: { ids: number[]; name?: string }) {
  const { data, save, busy, error, notices, markSeen } = usePersonal();
  const updates = new Map(notices?.map((n) => [n.book, n]));
  const items = new Map(
    [
      ...books.map((b) => ({
        id: Number(b.id),
        title: b.title,
        art: b.art,
        count: b.chapters.length,
        cover: undefined,
      })),
      ...usePublicBooks().map((b) => ({ ...b, art: b.id % 6 })),
    ].map((b) => [b.id, b] as const),
  );
  return (
    <div className="reading-log">
      {error && <p role="alert">{error}</p>}
      {ids.map((id) => {
        const b = items.get(id);
        const notice = name ? undefined : updates.get(id);
        return (
          <div className="personal-row" key={id}>
            {b ? (
              <Destination href={"/novel/" + id} className="recent-item">
                <Cover book={b} />
                <span className="recent-text">
                  <strong>{b.title}</strong>
                  <small>{b.count} chương</small>
                </span>
              </Destination>
            ) : notice ? (
              <Destination className="recent-item" href={"/novel/" + id}>
                Truyện #{id}
              </Destination>
            ) : (
              <span>Truyện không khả dụng</span>
            )}
            {notice && (
              <div className="story-notice">
                <strong>{notice.count} chương mới</strong>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void markSeen(notice)}
                  aria-label={"Đánh dấu đã xem · " + (b?.title ?? id)}
                >
                  Đánh dấu đã xem
                </button>
              </div>
            )}
            <button
              type="button"
              className="remove-item"
              disabled={busy}
              aria-label={
                (name ? "Bỏ khỏi bộ sưu tập" : "Bỏ yêu thích") +
                " · " +
                (b?.title ?? id)
              }
              onClick={() =>
                void save(
                  name
                    ? toggleCollection(data, name, id)
                    : { ...data, favorites: toggleId(ids, id) },
                )
              }
            >
              Bỏ
            </button>
          </div>
        );
      })}
    </div>
  );
}
export function PersonalPage({
  favorites = false,
  collection = "",
}: {
  favorites?: boolean;
  collection?: string;
}) {
  const { data, ready, busy, save, error, guest } = usePersonal();
  const [manage, edit] = useState(false);
  const selected =
    collection &&
    data.collections.find(
      (row) => collectionKey(row.name) === collectionKey(collection),
    );
  return (
    <section className="personal">
      {collection && (
        <Destination className="back" href="/collection">
          ← Bộ sưu tập
        </Destination>
      )}
      <div className="line">
        <h1>
          {favorites ? "Yêu thích" : selected ? selected.name : "Bộ sưu tập"}
        </h1>
        {selected && (
          <button
            type="button"
            className="control"
            aria-expanded={manage}
            onClick={() => edit(!manage)}
          >
            {manage ? "Đóng" : "Quản lý"}
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {guest && (
        <Destination className="btn" href="/login">
          Đăng nhập hoặc tạo tài khoản
        </Destination>
      )}
      {ready &&
        (favorites ? (
          data.favorites.length ? (
            <PersonalList ids={data.favorites} />
          ) : (
            <p>Nhấn Yêu thích trên trang truyện để lưu vào đây.</p>
          )
        ) : collection ? (
          selected ? (
            <section className="book-set">
              {manage && (
                <>
                  <Create key={selected.name} name={selected.name} />
                  <button
                    type="button"
                    className="remove-item"
                    disabled={busy}
                    onClick={async (e) => {
                      const button = e.currentTarget;
                      if (
                        !window.confirm(
                          "Xóa bộ sưu tập “" +
                            selected.name +
                            "”? Các truyện vẫn được giữ nguyên.",
                        )
                      )
                        return;
                      const saved = await save({
                        ...data,
                        collections: data.collections.filter(
                          (row) => row !== selected,
                        ),
                      });
                      if (saved && button.isConnected)
                        followLocal("/collection", true);
                    }}
                  >
                    Xóa bộ sưu tập
                  </button>
                </>
              )}
              {selected.books.length ? (
                <PersonalList ids={selected.books} name={selected.name} />
              ) : (
                <p>Chưa có truyện trong bộ sưu tập.</p>
              )}
            </section>
          ) : (
            <p>Không tìm thấy bộ sưu tập này.</p>
          )
        ) : (
          <>
            <Create />
            {!data.collections.length && (
              <p>Tạo bộ sưu tập rồi thêm truyện từ trang truyện.</p>
            )}
            {data.collections.map((c) => (
              <Destination
                key={c.name}
                className="row"
                href={collectionPath(c.name)}
              >
                <b>{c.name}</b>
                <small>{c.books.length} truyện</small>
                <span aria-hidden="true">→</span>
              </Destination>
            ))}
          </>
        ))}
    </section>
  );
}
