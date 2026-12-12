import Image from "next/image";
import { developmentProgress, project, projectIcon } from "@/lib/project";

export const dynamic = "force-dynamic";

export default function Home() {
  const { foundation, architecture, current, detailsUrl } = developmentProgress;

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16 sm:px-12">
      <p className="mb-5 text-xs font-semibold tracking-[0.25em] text-slate-400">DEVELOPMENT PREVIEW</p>
      <div className="flex items-center gap-3 sm:gap-5">
        <Image
          src={projectIcon.url}
          width={projectIcon.size}
          height={projectIcon.size}
          alt=""
          unoptimized
          className="size-14 shrink-0 sm:size-20"
        />
        <h1 className="min-w-0 text-4xl font-semibold tracking-tight sm:text-6xl">{project.name}</h1>
      </div>
      <p className="mt-5 text-lg leading-relaxed text-slate-300">Không gian lưu giữ những câu chuyện.</p>
      <section aria-labelledby="development-progress" className="mt-12 rounded-2xl border border-slate-700 bg-slate-900/60 p-6">
        <h2 id="development-progress" className="text-xl font-medium">Tiến độ phát triển</h2>
        <dl className="mt-4 divide-y divide-slate-700">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pb-3">
            <dt>{`Phase ${foundation.phase} · ${foundation.name}`}</dt>
            <dd className="text-sm text-emerald-300">{`Đã nghiệm thu · ${foundation.verified}/${foundation.total}`}</dd>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
            <dt>{`Phase ${architecture.phase} · ${architecture.name}`}</dt>
            <dd className="text-sm text-emerald-300">{`Đã nghiệm thu · ${architecture.verified}/${architecture.total}`}</dd>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pt-3">
            <dt>{`Phase ${current.phase} · ${current.name}`}</dt>
            <dd className="text-sm text-slate-300">{`Đang thực hiện · ${current.verified}/${current.total} mục`}</dd>
          </div>
        </dl>
        <p className="mt-5 text-sm text-slate-300">Bản demo dùng dữ liệu mẫu.</p>
        <a href={detailsUrl} className="mt-2 inline-block text-sm text-indigo-300 underline underline-offset-4">Xem tiến độ trên GitHub</a>
      </section>
      <footer className="mt-8 text-xs text-slate-400">
        <a href="https://github.com/Akai-Sin/NovelKioku" className="underline underline-offset-4">Mã nguồn</a>
        {" · "}
        <a href="https://github.com/Akai-Sin/NovelKioku/blob/main/LICENSE" className="underline underline-offset-4">AGPL-3.0</a>
      </footer>
    </main>
  );
}
