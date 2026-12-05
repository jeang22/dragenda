

export function mb(value: number) {
  return Math.max(0, Math.round((value / 1024 / 1024) * 10) / 10);
}
export function getMemory() {
  const mem = process.memoryUsage();
  return {
    rssMB: mb(mem.rss),
    heapUsedMB: mb(mem.heapUsed),
    heapTotalMB: mb(mem.heapTotal)
  };
}
