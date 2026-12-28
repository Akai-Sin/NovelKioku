export const project = Object.freeze({
  name: "NovelKioku",
  stage: "development",
});

// Only a full Git commit can select a tree within the public repository.
export function sourceUrl(commit: string | undefined) {
  const repository = "https://github.com/Akai-Sin/NovelKioku";
  return commit && /^[a-f0-9]{40}$/.test(commit) ? repository + "/tree/" + commit : repository;
}

// Update the version whenever the public icon bytes change, so browsers refresh it.
export const projectIcon = {
  favicon: "/favicon.ico?v=094bda0e",
  url: "/icon.png?v=094bda0e",
  size: 192,
} as const;

export const developmentProgress = {
  foundation: { phase: "01", name: "Foundation", verified: 10, total: 10 },
  architecture: { phase: "02", name: "System Architecture", verified: 6, total: 6 },
  database: { phase: "03", name: "Database & Storage", verified: 8, total: 8 },
  security: { phase: "04", name: "Security & Encryption", verified: 8, total: 8 },
  design: { phase: "05", name: "UI/UX & Design System", verified: 8, total: 8 },
  library: { phase: "06", name: "Novel Library", verified: 8, total: 8 },
  reader: { phase: "07", name: "Novel Reader", verified: 8, total: 8 },
  studio: { phase: "08", name: "Translation Studio", verified: 8, total: 8 },
  search: { phase: "09", name: "Search, Sync & Offline", verified: 7, total: 7 },
  recovery: { phase: "10", name: "Backup & Disaster Recovery", verified: 5, total: 5 },
  audit: { phase: "11", name: "Performance, Testing & Audit", verified: 7, total: 7 },
  weightedPercent: 98,
  detailsUrl: "https://github.com/Akai-Sin/NovelKioku/blob/main/PROJECT_STATUS.md",
} as const;

export function healthStatus() {
  return { status: "ok", stage: project.stage } as const;
}
