"use client";
import { Mine, MemberBooks } from "./member-books";
import { useMember, useReturning } from "./account";
import { Shelves } from "./shelves";
import { books } from "./books";
import { Destination } from "./destination";
export default function Library() {
  const member = useMember();
  const returning = useReturning();
  if (member === "error")
    return <p role="alert">Chưa tải được thư viện. Hãy tải lại trang.</p>;
  const loading = returning || (typeof member === "object" && member.loading);
  const ids = typeof member === "object" ? member.books : undefined;
  return (
    <>
      <Destination className="back" href="/">
        ← Trang chủ
      </Destination>
      <div className="line">
        <h1>Thư viện</h1>
        {!loading && (
          <small>
            {ids ? ids.length + " truyện đã lưu" : books.length + " truyện mẫu"}
          </small>
        )}
      </div>
      {!loading && (
        <>
          {ids ? <MemberBooks ids={ids} /> : <MemberBooks />}
          {ids?.length === 0 ? (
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
        </>
      )}
      <Mine />
    </>
  );
}
