import { useState } from "react";
import { account, useLists, useMember } from "./account";
import {
  emptyPersonal,
  validPersonal,
  validView,
  type Personal,
  type Notice,
} from "@/lib/personal";
export function usePersonal() {
  const { view, merge } = useLists();
  const member = useMember();
  const [busy, lock] = useState(false);
  const [error, report] = useState("");
  async function markSeen({ book, version }: Notice) {
    if (!view || busy) return;
    lock(true);
    report("");
    try {
      const response = await account({
        action: "personal",
        reader: view.reader,
        update: { book, version, revision: view.data.revision },
      });
      if (!response.ok) throw new Error();
      const next: unknown = await response.json();
      if (!validView(next) || next.reader !== view.reader) throw new Error();
      merge(next);
      if (next.notices?.some((n) => n.book === book))
        report("Có cập nhật mới. Hãy kiểm tra lại trước khi đánh dấu.");
    } catch {
      report("Chưa thể đánh dấu đã xem. Vui lòng thử lại.");
    } finally {
      lock(false);
    }
  }
  async function save(update: Personal) {
    if (!view || busy || !validPersonal(update)) return false;
    lock(true);
    report("");
    try {
      const response = await account({
        action: "personal",
        reader: view.reader,
        update,
      });
      if (!response.ok) throw new Error();
      const next: unknown = await response.json();
      if (!validView(next) || view.reader !== next.reader) throw new Error();
      merge(next);
      const expected = { ...update, revision: update.revision + 1 };
      if (
        next.data.revision !== expected.revision ||
        JSON.stringify(next.data.favorites) !==
          JSON.stringify(expected.favorites) ||
        next.data.collections.length !== expected.collections.length ||
        next.data.collections.some(
          (c, i) =>
            c.name !== expected.collections[i]?.name ||
            JSON.stringify(c.books) !==
              JSON.stringify(expected.collections[i]?.books),
        )
      ) {
        report(
          "Danh sách đã thay đổi trên thiết bị khác. Hãy kiểm tra rồi thử lại.",
        );
        return false;
      }
      return true;
    } catch {
      report("Không thể lưu. Hãy kiểm tra kết nối và đăng nhập lại nếu cần.");
      return false;
    } finally {
      lock(false);
    }
  }
  return {
    notices: view?.notices,
    markSeen,
    ready: !!view,
    guest:
      !view &&
      (member === "visitor" || member === "guest" || member === "disabled"),
    data: view?.data ?? emptyPersonal,
    error:
      error ||
      (!view && typeof member === "object" && !member.loading
        ? "Chưa thể mở danh sách cá nhân."
        : ""),
    busy,
    save,
  };
}
