"use client";
import { useEffect, useRef, useState } from "react";
import {
  isSessionList,
  type DeviceSession,
  type SessionRequest,
} from "@/lib/session-devices";
import { account } from "./account";

const date = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function SessionDevices({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="profile-option">
      <button
        type="button"
        className="toggle-option"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Phiên đăng nhập và thiết bị
        <span aria-hidden="true">{open ? "−" : "+"}</span>
      </button>
      {open && <DeviceList name={name} />}
    </div>
  );
}

function DeviceList({ name }: { name: string }) {
  const [rows, setRows] = useState<DeviceSession[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [target, setTarget] = useState<DeviceSession | "others">();
  const issuer = useRef("");
  const dialog = useRef<HTMLDialogElement>(null);
  const current = rows.find((row) => row.current);
  const [refresh, reload] = useState(0);
  useEffect(() => {
    if (busy) return;
    let generation = 0;
    async function load() {
      if (document.hidden) return;
      const id = ++generation;
      try {
        const r = await account({ action: "devices", op: "list", name });
        if (id !== generation) return;
        if (r.status === 401 || r.status === 403) {
          setRows([]);
          dialog.current?.close();
          setMessage("Phiên đã thay đổi. Hãy mở lại trang tài khoản.");
          return;
        }
        if (!r.ok) throw Error();
        const data: unknown = await r.json();
        if (id !== generation) return;
        if (!isSessionList(data)) throw Error();
        setRows(data);
        setMessage("");
      } catch {
        if (id === generation)
          setMessage("Không thể cập nhật danh sách thiết bị.");
      }
    }
    void load();
    document.addEventListener("visibilitychange", load);
    return () => {
      generation++;
      document.removeEventListener("visibilitychange", load);
    };
  }, [name, busy, refresh]);
  function ask(value: DeviceSession | "others") {
    if (!current) return;
    issuer.current = current.id;
    setTarget(value);
    setError("");
    dialog.current?.showModal();
  }
  async function revoke() {
    if (!current || !target || busy) return;
    setBusy(true);
    const base = { action: "devices", current: issuer.current, name } as const;
    const request: SessionRequest =
      target === "others"
        ? { ...base, op: "others" }
        : { ...base, op: "revoke", target: target.id };
    try {
      const r = await account(request);
      if (!r.ok) throw Error();
      const data: unknown = await r.json();
      if (!isSessionList(data)) throw Error();
      setRows(data);
    } catch {
      setError("Không thể đăng xuất. Hãy kiểm tra lại danh sách thiết bị.");
    } finally {
      dialog.current?.close();
      setBusy(false);
    }
  }
  return (
    <div className="recovery devices" aria-label="Các phiên đăng nhập">
      {rows.map((row) => (
        <div className="device" key={row.id}>
          <div>
            <strong>{row.label}</strong>
            <small>
              {row.seen
                ? "Hoạt động gần nhất · " + date.format(row.seen)
                : "Chưa có thông tin hoạt động"}
            </small>
          </div>
          {row.current ? (
            <span>Phiên hiện tại</span>
          ) : (
            <button
              type="button"
              className="reveal"
              disabled={busy}
              onClick={() => ask(row)}
            >
              Đăng xuất
            </button>
          )}
        </div>
      ))}
      {rows.length > 1 && (
        <button
          type="button"
          className="control"
          disabled={busy}
          onClick={() => ask("others")}
        >
          Đăng xuất tất cả phiên khác
        </button>
      )}
      {(error || message) && (
        <p role="alert">
          {error || message}{" "}
          <button
            type="button"
            className="address-change"
            onClick={() => {
              setError("");
              reload(refresh + 1);
            }}
          >
            Thử lại
          </button>
        </p>
      )}
      <dialog
        ref={dialog}
        className="address-dialog"
        aria-label="Xác nhận đăng xuất"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => setTarget(undefined)}
      >
        <strong>
          {target === "others"
            ? "Đăng xuất tất cả phiên khác?"
            : "Đăng xuất phiên này?"}
        </strong>
        {target && target !== "others" && (
          <p>
            {target.label} {target.seen && "· " + date.format(target.seen)}
          </p>
        )}
        <p>Bạn vẫn đăng nhập trên phiên hiện tại.</p>
        <div className="tools">
          <button
            type="button"
            className="control"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            Hủy
          </button>
          <button
            type="button"
            className="reveal"
            disabled={busy}
            onClick={() => void revoke()}
          >
            Đăng xuất
          </button>
        </div>
      </dialog>
    </div>
  );
}
