import type { ReactNode } from "react";
import { Header } from "./header";
import "./catalog.css";

export const dynamic = "force-dynamic";

export default function Catalog({ children }: { children: ReactNode }) {
  return (
    <div className="nk-catalog">
      <a className="nk-skip nk-link nk-touch-link" href="#content">
        Đến nội dung
      </a>
      <Header />
      <main id="content" tabIndex={-1}>
        {children}
      </main>
      <footer>
        <small>NovelKioku · Thư viện mẫu · Không lưu dữ liệu</small>
        <a href="https://github.com/Akai-Sin/NovelKioku">Mã nguồn</a>
        <a href="https://github.com/Akai-Sin/NovelKioku/blob/main/LICENSE">
          AGPL-3.0
        </a>
      </footer>
    </div>
  );
}
