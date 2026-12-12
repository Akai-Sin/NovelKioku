export const project = Object.freeze({
  name: "NovelKioku",
  phase: 1,
  phaseName: "Foundation",
  stage: "foundation",
  demoOnly: true,
});

export function healthStatus() {
  return { status: "ok", stage: project.stage } as const;
}
