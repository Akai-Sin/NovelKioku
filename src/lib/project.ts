export const project = Object.freeze({
  name: "NovelKioku",
  stage: "foundation",
  demoOnly: true,
});

export const developmentProgress = {
  foundation: { phase: "01", name: "Foundation", verified: 10, total: 10 },
  architecture: { phase: "02", name: "System Architecture", verified: 6, total: 6 },
  current: { phase: "03", name: "Database & Storage", verified: 4, total: 8 },
  detailsUrl: "https://github.com/Akai-Sin/NovelKioku/blob/main/PROJECT_STATUS.md",
} as const;

export function healthStatus() {
  return { status: "ok", stage: project.stage } as const;
}
