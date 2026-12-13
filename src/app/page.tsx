import Image from "next/image";
import { Panel, UiLink } from "./_ui/primitives";
import { ComponentPreview } from "./_ui/component-preview";
import { WorkspacePreview } from "./_ui/workspace-preview";
import { developmentProgress, project, projectIcon } from "@/lib/project";

export const dynamic = "force-dynamic";

export default function Home() {
  const { foundation, architecture, database, security, design, library, reader, studio, current, weightedPercent, detailsUrl } = developmentProgress;
  const accepted = [foundation, architecture, database, security, design, library, reader, studio];

  return (
    <main aria-label="NovelKioku" className="nk-shell nk-app-shell">
      <a className="nk-skip nk-link nk-touch-link" href="#library-preview">Bỏ qua điều hướng, đến thư viện</a>
      <header>
        <p lang="en" className="nk-muted nk-small mb-5 font-semibold tracking-[0.15em]">DEVELOPMENT PREVIEW</p>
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
      <WorkspacePreview />
      <div className="nk-preview-details">
      <Panel id="development-progress" title="Tiến độ phát triển">
        <p className="mt-4">{`Đã nghiệm thu ${accepted.length}/12 giai đoạn · ${weightedPercent}% theo trọng số lộ trình`}</p>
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
        <UiLink href={detailsUrl}>Xem tiến độ trên GitHub</UiLink>
      </Panel>
      <Panel id="reading-typography" title="Mẫu chữ tiếng Việt">
        <p className="nk-muted nk-small mt-2">Đoạn văn tự tạo để kiểm tra phông chữ, dấu tiếng Việt và khoảng cách dòng. Không phải dữ liệu thư viện.</p>
        <div className="nk-reading-text mt-4" lang="vi">
          <p>Chiều yên ả, ánh nắng cuối ngày rơi xuống hiên nhà. Những trang sách còn mở, bên cạnh là một tách trà ấm. Gió khẽ lướt qua ô cửa, mang theo hương thơm của cây cỏ sau cơn mưa.</p>
          <p>{"Thử dấu tiếng Việt: ă â ê ô ơ ư đ, ắ ằ ẵ ẳ ặ, ế ề ễ ể ệ, ớ ờ ỡ ở ợ, ứ ừ ữ ử ự; a\u0306\u0301."}</p>
        </div>
      </Panel>
      <ComponentPreview />
      <nav aria-label="Điều hướng mẫu" className="nk-footer">
        <UiLink href="#development-progress">Tiến độ</UiLink>
        <UiLink href="#reading-typography">Typography</UiLink>
        <UiLink href="#component-preview">Components</UiLink>
      </nav>
      <footer className="nk-footer nk-small">
        <UiLink href="https://github.com/Akai-Sin/NovelKioku">Mã nguồn</UiLink>
        <UiLink href="https://github.com/Akai-Sin/NovelKioku/blob/main/LICENSE">AGPL-3.0</UiLink>
      </footer>
      </div>
    </main>
  );
}
