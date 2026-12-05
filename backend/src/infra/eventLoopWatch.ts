import { monitorEventLoopDelay } from 'node:perf_hooks';
import { setGauge } from './observability';

const SAMPLE_INTERVAL_MS = 5000;

const histogram = monitorEventLoopDelay({ resolution: 20 });
histogram.enable();

let lastSnapshot = { meanMs: 0, maxMs: 0, p99Ms: 0 };

export function getEventLoopLag() {
  return lastSnapshot;
}

export function startEventLoopWatch() {
  const timer = setInterval(() => {
    lastSnapshot = {
      meanMs: Number.isFinite(histogram.mean) ? histogram.mean / 1e6 : 0,
      maxMs: Number.isFinite(histogram.max) ? histogram.max / 1e6 : 0,
      p99Ms: Number.isFinite(histogram.percentile(99)) ? histogram.percentile(99) / 1e6 : 0,
    };
    setGauge('nodejs_event_loop_lag_mean_ms', lastSnapshot.meanMs);
    setGauge('nodejs_event_loop_lag_max_ms', lastSnapshot.maxMs);
    setGauge('nodejs_event_loop_lag_p99_ms', lastSnapshot.p99Ms);
    // Reset so each snapshot reflects the last interval, not the whole process lifetime.
    histogram.reset();
  }, SAMPLE_INTERVAL_MS);
  timer.unref?.();
}
