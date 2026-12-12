import Image from "next/image";
import { developmentProgress, project, projectIcon } from "@/lib/project";

export const dynamic = "force-dynamic";

export default function Home() {
  const { foundation, architecture, database, security, current, detailsUrl } = developmentProgress;
  const accepted = [foundation, architecture, database, security];

  return (
    <main className="nk-shell">
      <header>
        <p className="nk-muted nk-small mb-5 font-semibold tracking-[0.15em]">DEVELOPMENT PREVIEW</p>
        <div className="nk-brand">
          <Image
            src={projectIcon.url}
            width={projectIcon.size}
            height={projectIcon.size}
            alt=""
            unoptimized
            className="size-14 shrink-0 sm:size-20"
          />
          <h1 className="nk-title">{project.name}</h1>
        </div>
        <p className="nk-muted mt-4 text-lg leading-relaxed">Không gian lưu giữ những câu chuyện.</p>
      </header>
      <section aria-labelledby="development-progress" className="nk-panel nk-section">
        <h2 id="development-progress" className="nk-heading">Tiến độ phát triển</h2>
        <dl className="mt-4">
          {accepted.map(phase => (
            <div key={phase.phase} className="nk-progress-row">
              <dt>{`Phase ${phase.phase} · ${phase.name}`}</dt>
              <dd className="nk-success nk-small">{`Đã nghiệm thu · ${phase.verified}/${phase.total}`}</dd>
            </div>
          ))}
          <div className="nk-progress-row">
            <dt>{`Phase ${current.phase} · ${current.name}`}</dt>
            <dd className="nk-muted nk-small">{`Đang thực hiện · ${current.verified}/${current.total} mục`}</dd>
          </div>
        </dl>
        <p className="nk-muted nk-small mt-4">Bản demo dùng dữ liệu mẫu. Nghiệm thu ở phạm vi phát triển, chưa mở dữ liệu thật.</p>
        <a href={detailsUrl} className="nk-link nk-touch-link nk-small">Xem tiến độ trên GitHub</a>
      </section>
      <section aria-labelledby="reading-typography" className="nk-panel nk-section">
        <h2 id="reading-typography" className="nk-heading">Mẫu chữ tiếng Việt</h2>
        <p className="nk-muted nk-small mt-2">Đoạn văn tự tạo để kiểm tra phông chữ, dấu tiếng Việt và khoảng cách dòng. Không phải dữ liệu thư viện.</p>
        <div className="nk-reading-text mt-4" lang="vi">
          <p>Chiều yên ả, ánh nắng cuối ngày rơi xuống hiên nhà. Những trang sách còn mở, bên cạnh là một tách trà ấm. Gió khẽ lướt qua ô cửa, mang theo hương thơm của cây cỏ sau cơn mưa.</p>
          <p>{"Thử dấu tiếng Việt: ă â ê ô ơ ư đ, ắ ằ ẵ ẳ ặ, ế ề ễ ể ệ, ớ ờ ỡ ở ợ, ứ ừ ữ ử ự; a\u0306\u0301."}</p>
        </div>
      </section>
      <footer className="nk-footer nk-small">
        <a href="https://github.com/Akai-Sin/NovelKioku" className="nk-link nk-touch-link">Mã nguồn</a>
        <a href="https://github.com/Akai-Sin/NovelKioku/blob/main/LICENSE" className="nk-link nk-touch-link">AGPL-3.0</a>
      </footer>
    </main>
  );
}
