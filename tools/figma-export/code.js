figma.showUI(__html__, { width: 420, height: 320, themeColors: true });

async function findNode(id) {
  const direct = await figma.getNodeByIdAsync(id).catch(() => null);
  if (direct) return direct;
  const parts = id.split(";");
  if (parts.length > 1) {
    const inner = await figma.getNodeByIdAsync(parts[parts.length - 1]).catch(() => null);
    if (inner) return inner;
  }
  return null;
}

figma.ui.onmessage = async (message) => {
  if (message.type !== "export") return;
  const jobs = message.jobs || [];
  for (let index = 0; index < jobs.length; index++) {
    const job = jobs[index];
    try {
      const node = await findNode(job.id);
      if (!node) throw new Error("Layer not found");
      const settings =
        job.format === "svg"
          ? { format: "SVG" }
          : { format: "PNG", constraint: { type: "SCALE", value: job.scale || 1 } };
      const bytes = await node.exportAsync(settings);
      figma.ui.postMessage({
        type: "asset",
        index,
        total: jobs.length,
        job,
        bytes: Array.from(bytes),
      });
    } catch (error) {
      figma.ui.postMessage({
        type: "asset-error",
        index,
        total: jobs.length,
        job,
        message: error && error.message ? error.message : "Export failed",
      });
    }
  }
  figma.ui.postMessage({ type: "done" });
};
