"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";

export function AddressDialog({
  title,
  email,
  hint,
  busy,
  onClose,
  children,
  removeLabel,
  error,
}: {
  title: string;
  email: string | undefined;
  hint?: string | undefined;
  busy: boolean;
  onClose: () => void;
  children: (remove: boolean) => ReactNode;
  removeLabel: string | undefined;
  error: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<"edit" | "remove">();
  const removing = mode === "remove";
  useEffect(() => {
    if (removing && !removeLabel) dialog.current?.close();
  }, [removing, removeLabel]);
  const heading = removing ? removeLabel : title;
  function show(next: "edit" | "remove") {
    setMode(next);
    dialog.current?.showModal();
  }
  return (
    <>
      <div className="address-row">
        <span>{email ?? "—"}</span>
        <button
          type="button"
          className="address-change"
          aria-haspopup="dialog"
          onClick={() => show("edit")}
        >
          Thay đổi
        </button>
      </div>
      {removeLabel && (
        <button
          type="button"
          className="reveal"
          aria-haspopup="dialog"
          onClick={() => show("remove")}
        >
          {removeLabel}
        </button>
      )}
      <dialog
        ref={dialog}
        className="address-dialog"
        aria-label={heading}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          setMode(undefined);
          onClose();
        }}
      >
        <div className="address-title">
          <strong>{heading}</strong>
          <button
            type="button"
            disabled={busy}
            aria-label="Đóng"
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </div>
        {!removing && hint && <p>{hint}</p>}
        {mode && children(removing)}
        {error && <p role="alert">{error}</p>}
      </dialog>
    </>
  );
}
