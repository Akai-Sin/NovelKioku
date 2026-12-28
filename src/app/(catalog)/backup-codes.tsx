"use client";
import { useState, useEffect, useRef } from "react";
import { validBatch } from "@/lib/factor-codes";
import { account } from "./account";

export function BackupCodes() {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState<number>();
  const [error, setError] = useState("");
  const [codes, setCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    let serial = 0;
    async function refresh() {
      if (document.hidden || modal.current?.open) return;
      const n = ++serial;
      try {
        const res = await account({ action: "backupCodes", op: "count" });
        if (!res.ok) throw Error();
        const data: unknown = await res.json();
        if (
          !data ||
          typeof data !== "object" ||
          !("count" in data) ||
          typeof data.count !== "number" ||
          !Number.isInteger(data.count) ||
          data.count < 0 ||
          data.count > 8
        )
          throw Error();
        if (serial === n && !modal.current?.open) {
          setCount(data.count);
          setError("");
        }
      } catch {
        if (serial === n && !modal.current?.open)
          setError("Không thể kiểm tra số mã còn lại.");
      }
    }
    void refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      serial++;
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [busy]);

  async function issue(password: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await account({
        action: "backupCodes",
        op: "issue",
        password,
      });
      if (!res.ok) throw Error();
      const data: unknown = await res.json();
      if (
        !data ||
        typeof data !== "object" ||
        !("codes" in data) ||
        !validBatch(data.codes)
      )
        throw Error();
      setCodes(data.codes);
      setCount(data.codes.length);
    } catch {
      setError(
        "Không xác nhận được bộ mã mới. Kiểm tra mật khẩu và tạo lại trước khi dùng.",
      );
    } finally {
      form.current?.reset();
      setBusy(false);
    }
  }
  return (
    <div className="recovery">
      <button
        className="control secondary"
        type="button"
        onClick={() => {
          setOpen(true);
          setError("");
          modal.current?.showModal();
        }}
      >
        <span className="backup-label">
          <span aria-hidden="true">Mã khôi phục 2FA · Còn 8</span>
          <span>
            Mã khôi phục 2FA{count !== undefined && " · Còn " + count}
          </span>
        </span>
      </button>
      {error && !open && <p role="alert">{error}</p>}
      <dialog
        className="address-dialog"
        ref={modal}
        aria-label="Mã khôi phục 2FA"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          form.current?.reset();
          setOpen(false);
          setCodes([]);
          setError("");
        }}
      >
        <h2>Mã khôi phục 2FA</h2>
        {codes.length ? (
          <>
            <p>
              Hãy lưu các mã này ở nơi an toàn. Bạn chỉ xem được một lần. Khi
              mất Authenticator, dùng mật khẩu và một mã để gỡ 2FA. Các mã còn
              lại sẽ bị hủy.
            </p>
            <div className="backup-batch">
              {codes.map((c, i) => (
                <code key={i}>{c}</code>
              ))}
            </div>
          </>
        ) : (
          <form
            method="post"
            ref={form}
            onSubmit={(e) => {
              e.preventDefault();
              void issue(String(new FormData(e.currentTarget).get("password")));
            }}
          >
            <p>Tạo 8 mã mới sẽ vô hiệu hóa toàn bộ mã cũ.</p>
            <label>
              Mật khẩu hiện tại
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                required
                maxLength={256}
                disabled={busy}
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <button type="submit" className="control" disabled={busy}>
              Tạo 8 mã mới
            </button>
          </form>
        )}
        <button
          type="button"
          className="reveal"
          disabled={busy}
          onClick={() => modal.current?.close()}
        >
          {codes.length ? "Đã lưu và đóng" : "Hủy"}
        </button>
      </dialog>
    </div>
  );
}
