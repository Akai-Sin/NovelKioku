import { Badge, UiLink } from "./primitives";
import { LibraryPreview, ReaderPreview } from "./library-reader-preview";
import { StudioPreview } from "./studio-preview";

const areas = [
  { id: "library-preview", name: "Thư viện", subtitle: "Novel Library", description: "Sắp xếp truyện, tập và chương trong một không gian lưu trữ riêng." },
  { id: "reader-preview", name: "Đọc truyện", subtitle: "Novel Reader", description: "Không gian đọc tập trung, với kiểu chữ và chiều rộng dòng phù hợp tiếng Việt." },
  { id: "studio-preview", name: "Bàn dịch", subtitle: "Translation Studio", description: "Biên tập bản dịch tiếng Việt và quản lý lịch sử chỉnh sửa." },
] as const;

export function WorkspacePreview() {
  return (
    <section aria-labelledby="workspace-preview-title" className="nk-workspace">
      <div className="nk-workspace-intro">
        <h2 id="workspace-preview-title" className="nk-heading">Không gian làm việc</h2>
        <Badge>Giao diện mẫu · Đang khóa dữ liệu thật</Badge>
        <p className="nk-muted nk-small">Điều hướng giữa các khu vực mẫu trên trang này. Chưa kết nối thư viện, phiên đăng nhập hay dịch vụ lưu trữ.</p>
      </div>
      <div className="nk-workspace-layout">
        <nav aria-label="Không gian làm việc mẫu" className="nk-workspace-nav">
          <ul>
            {areas.map(area => (
              <li key={area.id}><UiLink href={"#" + area.id}>{area.name}</UiLink></li>
            ))}
          </ul>
        </nav>
        <div className="nk-workspace-content">
          {areas.map(area => (
            <section key={area.id} id={area.id} tabIndex={-1} aria-labelledby={area.id + "-title"} className="nk-workspace-area">
              <p lang="en" className="nk-muted nk-small">{area.subtitle}</p>
              <h3 id={area.id + "-title"} className="nk-heading">{area.name}</h3>
              <p className="mt-2">{area.description}</p>
              <p className="nk-muted nk-small mt-2">Chưa khả dụng với dữ liệu thật.</p>
              {area.id === "library-preview" && <LibraryPreview />}
              {area.id === "reader-preview" && <ReaderPreview />}
              {area.id === "studio-preview" && <StudioPreview />}
            </section>
          ))}
        </div>
      </div>
    </section>
  );
}
