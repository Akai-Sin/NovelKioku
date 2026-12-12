import Image from "next/image";
import { developmentProgress, project, projectIcon } from "@/lib/project";

export const dynamic = "force-dynamic";

export default function Home() {
  const { foundation, architecture, database, security, current, detailsUrl } = developmentProgress;
  const accepted = [foundation, architecture, database, security];

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16 sm:px-12">
      <p className="nk-muted mb-5 text-xs font-semibold tracking-[0.25em]">DEVELOPMENT PREVIEW</p>
      <div className="flex flex-wrap items-center gap-3 sm:gap-5">
        <Image
          src={projectIcon.url}
          width={projectIcon.size}
          height={projectIcon.size}
          alt=""
          unoptimized
          className="size-14 shrink-0 sm:size-20"
        />
        <h1 className="min-w-0 text-4xl font-semibold tracking-tight sm:text-6xl break-words">{project.name}</h1>
      </div>
      <p className="nk-muted mt-5 text-lg leading-relaxed">Không gian lưu giữ những câu chuyện.</p>
      <section aria-labelledby="development-progress" className="nk-panel mt-12 rounded-2xl p-6">
        <h2 id="development-progress" className="text-xl font-medium">Tiến độ phát triển</h2>
        <dl className="mt-4 divide-y divide-[var(--nk-border)]">
          {accepted.map(phase => (
            <div key={phase.phase} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
              <dt>{`Phase ${phase.phase} · ${phase.name}`}</dt>
              <dd className="nk-success text-sm">{`Đã nghiệm thu · ${phase.verified}/${phase.total}`}</dd>
            </div>
          ))}
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pt-3">
            <dt>{`Phase ${current.phase} · ${current.name}`}</dt>
            <dd className="nk-muted text-sm">{`Đang thực hiện · ${current.verified}/${current.total} mục`}</dd>
          </div>
        </dl>
        <p className="nk-muted mt-5 text-sm">Bản demo dùng dữ liệu mẫu. Nghiệm thu ở phạm vi phát triển, chưa mở dữ liệu thật.</p>
        <a href={detailsUrl} className="nk-link mt-2 inline-block text-sm">Xem tiến độ trên GitHub</a>
      </section>
      <footer className="nk-muted mt-8 text-xs">
        <a href="https://github.com/Akai-Sin/NovelKioku" className="nk-link">Mã nguồn</a>
        {" · "}
        <a href="https://github.com/Akai-Sin/NovelKioku/blob/main/LICENSE" className="nk-link">AGPL-3.0</a>
      </footer>
    </main>
  );
}
