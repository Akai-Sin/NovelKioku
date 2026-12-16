"use client";
import { useEffect, useState } from "react";
import {
  ShelfControl,
  account,
  useMember,
  useOwnedUpdate,
  usePublicBooks,
} from "./account";
import { listings } from "@/lib/story";
import { EraseStory } from "./erase-story";
import { Destination } from "./destination";
import { Cover } from "./shelves";

export function MemberBooks({
  ids,
  home = false,
}: {
  ids?: number[];
  home?: boolean;
}) {
  const entries = usePublicBooks().filter(
    (row) => !ids || ids.includes(row.id),
  );
  const unavailable = ids?.filter(
    (id) => id >= 10001 && !entries.some((row) => row.id === id),
  );
  if (!entries.length && !unavailable?.length)
    return home || ids ? null : <p>Chưa có truyện đã đăng công khai.</p>;
  return (
    <>
      {unavailable?.map((id) => (
        <p key={id}>
          Truyện #{id} hiện không khả dụng. <ShelfControl book={id} />
        </p>
      ))}
      {home && (
        <div className="line">
          <h2>Truyện đã đăng</h2>
          <Destination className="back" href="/catalog">
            Xem tất cả →
          </Destination>
        </div>
      )}
      <div className="shelves">
        {entries.slice(0, home ? 6 : entries.length).map((item) => (
          <Destination key={item.id} href={"/novel/" + item.id}>
            <Cover book={{ art: item.id % 6, cover: item.cover }} />
            <strong>{item.title}</strong>
            <small>{item.count} chương</small>
          </Destination>
        ))}
      </div>
    </>
  );
}
export function Mine({
  book,
  drafts = false,
}: {
  book?: number;
  drafts?: boolean;
}) {
  const member = useMember();
  const name = typeof member === "object" ? member.name : null;
  const rows = typeof member === "object" ? (member.owned ?? []) : [];
  const updateOwned = useOwnedUpdate();
  const [error, failed] = useState(false);
  useEffect(() => {
    let active = true;
    if (name)
      void account({ action: "mine" })
        .then(async (r) => {
          if (!r.ok) throw new Error();
          const data = listings(await r.json());
          if (active) {
            updateOwned(name, data);
            failed(false);
          }
        })
        .catch(() => {
          if (active) {
            updateOwned(name, []);
            failed(true);
          }
        });
    return () => {
      active = false;
    };
  }, [name, updateOwned]);
  if (typeof member !== "object")
    return drafts ? (
      <section>
        <h1>Bản nháp</h1>
        {member === "guest" || member === "visitor" ? (
          <Destination href="/login" className="back">
            Đăng nhập để xem bản nháp
          </Destination>
        ) : (
          member !== "pending" && (
            <p role="alert">Chưa thể xác minh tài khoản.</p>
          )
        )}
      </section>
    ) : null;
  const shown = drafts ? rows.filter((row) => !row.visible) : rows;
  if (book)
    return rows.some((row) => row.id === book) ? (
      <Destination className="back" href={"/novel/" + book + "/studio"}>
        Quản lý truyện
      </Destination>
    ) : null;
  return (
    <section>
      <div className="line">
        {drafts ? <h1>Bản nháp</h1> : <h2>Truyện của tôi</h2>}
        <Destination className="back" href="/import-novel">
          Đăng truyện →
        </Destination>
      </div>
      {error ? (
        <p role="alert">Chưa tải được truyện của bạn.</p>
      ) : drafts && member.owned && !shown.length ? (
        <p>Chưa có bản nháp.</p>
      ) : (
        shown.map((row) =>
          row.erasing ? (
            <div key={row.id} className="row">
              <b>{row.title}</b>
              <small>Chưa xóa xong</small>
              <EraseStory
                book={row.id}
                version={row.erasing}
                title={row.title}
                name={member.name}
                resume
              />
            </div>
          ) : (
            <Destination
              key={row.id}
              className="row"
              href={"/novel/" + row.id + "/studio"}
            >
              <b>{row.title}</b>
              <small>
                {row.visible ? "Công khai" : "Riêng tư"} · {row.count} chương
              </small>
              <span>Quản lý →</span>
            </Destination>
          ),
        )
      )}
    </section>
  );
}
