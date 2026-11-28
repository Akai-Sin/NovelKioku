import { project } from "@/lib/project.mjs";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16 sm:px-12">
      <p className="mb-5 text-xs font-semibold tracking-[0.25em] text-slate-400">DEVELOPMENT PREVIEW</p>
      <h1 className="text-5xl font-semibold tracking-tight sm:text-6xl">{project.name}</h1>
      <p className="mt-5 text-lg leading-relaxed text-slate-300">Không gian lưu giữ những câu chuyện.</p>
      <section aria-label="Trạng thái phát triển" className="mt-12 rounded-2xl border border-slate-700 bg-slate-900/60 p-6">
        <p className="text-sm text-slate-400">Phase 0{project.phase}</p>
        <h2 className="mt-1 text-xl font-medium">{project.phaseName}</h2>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">Bản khởi tạo kỹ thuật. Chưa hỗ trợ đăng nhập, lưu trữ hoặc đọc dữ liệu thật.</p>
      </section>
    </main>
  );
}
