"use client";
import { useRef, useState } from "react";
import { account } from "./account";
import { record } from "@/lib/story";

export function EraseStory({
  book,
  version,
  title,
  name,
  resume = false,
  disabled = false,
  dirty = false,
  onDone,
}: {
  book: number;
  version: string;
  title: string;
  name: string;
  resume?: boolean;
  disabled?: boolean;
  dirty?: boolean;
  onDone?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const lock = useRef(false);
  const [phrase, type] = useState("");
  const [working, setWorking] = useState(false);
  const [error, report] = useState("");
  const confirmed = phrase.trim().toLocaleUpperCase("vi") === "XÓA";
  async function erase() {
    if (lock.current || disabled || !confirmed) return;
    lock.current = true;
    setWorking(true);
    report("");
    try {
      for (;;) {
        const response = await account({
          action: "eraseStory",
          account: name,
          book,
          base: version,
          confirm: true,
        });
        if (response.status === 409)
          return report(
            "Truyện đã thay đổi. Hãy tải lại và kiểm tra bản mới trước khi xóa.",
          );
        if (response.status === 423)
          return report(
            "Một lần lưu chưa kết thúc. Vui lòng thử lại sau 2 phút.",
          );
        if (response.status === 403 || response.status === 401)
          return report("Không có quyền xóa. Hãy kiểm tra tài khoản của bạn.");
        const result: unknown = await response.json();
        if (!record(result)) throw new Error();
        if (response.status === 202 && result.state === "more") continue;
        if (response.status !== 200 || result.state !== "done")
          throw new Error();
        onDone?.();
        window.location.replace("/library");
        return;
      }
    } catch {
      report(
        "Chưa xác nhận xóa xong. Hãy thử lại hoặc tiếp tục xóa trong Thư viện.",
      );
    } finally {
      lock.current = false;
      setWorking(false);
    }
  }
  return (
    <div className="erase-story">
      <button
        type="button"
        className="erase-open"
        disabled={disabled || working}
        onClick={() => {
          type("");
          report("");
          dialog.current?.showModal();
        }}
      >
        {resume ? "Tiếp tục xóa" : "Xóa truyện"}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={"erase-" + book}
        onCancel={(event) => {
          if (working) event.preventDefault();
        }}
      >
        <h2 id={"erase-" + book}>Xóa vĩnh viễn truyện?</h2>
        <p>
          <strong>{title}</strong>
        </p>
        <p>
          Truyện, toàn bộ chương, ảnh bìa và các bản sao do NovelKioku quản lý
          sẽ bị xóa. Bạn không thể hoàn tác.
        </p>
        {dirty && <p>Các thay đổi chưa lưu cũng sẽ mất.</p>}
        <label>
          Nhập <strong>XÓA</strong> để xác nhận
          <input
            autoComplete="off"
            disabled={working}
            value={phrase}
            onChange={(e) => type(e.target.value)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="tools">
          <button
            className="control"
            type="button"
            disabled={working}
            onClick={() => dialog.current?.close()}
          >
            Hủy
          </button>
          <button
            className="control erase-confirm"
            type="button"
            aria-busy={working}
            disabled={!confirmed || working || disabled}
            onClick={() => void erase()}
          >
            {working ? "Đang xóa…" : "Xóa vĩnh viễn"}
          </button>
        </div>
      </dialog>
    </div>
  );
}
