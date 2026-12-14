"use client";
import { Mine, MemberBooks } from "./member-books";
import { useMember } from "./account";
import { Shelves } from "./shelves";
import { books } from "./books";
import { Destination } from "./destination";
export default function Library() {
  const member = useMember();
  if (member === "pending") return <p role="status">Đang mở thư viện…</p>;
  if (member === "error")
    return <p role="alert">Chưa tải được thư viện. Hãy tải lại trang.</p>;
  const loading = typeof member === "object" && member.loading;
  const ids = typeof member === "object" ? member.books : undefined;
  return (
    <>
      <Destination className="back" href="/">
        ← Trang chủ
      </Destination>
      <div className="line">
        <h1>Thư viện</h1>
        <small>
          {loading
            ? "Đang tải…"
            : ids
              ? ids.length + " truyện đã lưu"
              : books.length + " truyện mẫu"}
        </small>
      </div>
      {ids ? <MemberBooks ids={ids} /> : <MemberBooks />}
      {loading ? (
        <p role="status">Đang tải truyện đã lưu…</p>
      ) : ids?.length === 0 ? (
        <p>
          Thư viện của bạn còn trống.{" "}
          <Destination className="back" href="/">
            Tìm truyện để thêm →
          </Destination>
        </p>
      ) : ids ? (
        <Shelves ids={ids} />
      ) : (
        <Shelves />
      )}
      <Mine />
    </>
  );
}
