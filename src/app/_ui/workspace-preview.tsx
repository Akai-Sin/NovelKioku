"use client";

import { useEffect, useState } from "react";
import { LibraryPreview, ReaderPreview } from "./library-reader-preview";
import { StudioPreview } from "./studio-preview";

const areas = [
  { id: "library-preview", name: "Thư viện", subtitle: "Novel Library", description: "Sắp xếp truyện, tập và chương trong một không gian lưu trữ riêng." },
  { id: "reader-preview", name: "Đọc truyện", subtitle: "Novel Reader", description: "Không gian đọc tập trung, với kiểu chữ và chiều rộng dòng phù hợp tiếng Việt." },
  { id: "studio-preview", name: "Bàn dịch", subtitle: "Translation Studio", description: "Biên tập bản dịch tiếng Việt và quản lý lịch sử chỉnh sửa." },
] as const;

const icons = [
  "M4 4v16m5-16v16m5-15 5 14",
  "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  "M4 20l1-5L17 3l4 4L9 19zM14 6l4 4M14 20h7",
];

export function WorkspacePreview() {
  const [chapter, setChapter] = useState(0);
  const [active, setActive] = useState<string>(areas[0].id);
  useEffect(() => {
    const sections = areas.map(area => document.getElementById(area.id));
    function update() {
      const current = sections.findLast(section => section && section.getBoundingClientRect().top <= innerHeight / 3);
      setActive(current?.id ?? areas[0].id);
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  return (
    <section aria-labelledby="workspace-preview-title" className="nk-workspace">
      <h2 id="workspace-preview-title" className="sr-only">Không gian làm việc</h2>
      <div className="nk-workspace-layout">
        <nav aria-label="Không gian làm việc mẫu" className="nk-workspace-nav">
          <ul>
            {areas.map((area, i) => (
              <li key={area.id}>
                <a className="nk-touch-link" href={"#" + area.id} aria-current={active === area.id ? "location" : undefined}>
                  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={icons[i]} /></svg>
                  {area.name}
                </a>
              </li>
            ))}
          </ul>
          <p className="nk-small nk-muted">Giao diện mẫu · Đang khóa dữ liệu thật</p>
        </nav>
        <div className="nk-workspace-content">
          {areas.map(area => (
            <section key={area.id} id={area.id} tabIndex={-1} aria-labelledby={area.id + "-title"} className="nk-workspace-area">
              <p lang="en" className="nk-muted nk-small">{area.subtitle}</p>
              <h3 id={area.id + "-title"} className="nk-heading">{area.name}</h3>
              <p className="sr-only">{area.description}</p>
              {area.id === "library-preview" && <LibraryPreview index={chapter} />}
              {area.id === "reader-preview" && <ReaderPreview index={chapter} setIndex={setChapter} />}
              {area.id === "studio-preview" && <StudioPreview />}
            </section>
          ))}
        </div>
      </div>
    </section>
  );
}
