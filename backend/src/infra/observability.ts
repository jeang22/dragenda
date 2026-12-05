import { AsyncLocalStorage } from 'async_hooks';
import { randomUUID } from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { appLogger } from './logger';

type MetricLabels = Record<string, string | number | boolean | null | undefined>;
type LogLevel = 'debug' | 'info' | 'warn' | 'error';

type RequestContext = {
  correlationId: string;
  companyId?: string;
  path?: string;
  method?: string;
};

const requestContext = new AsyncLocalStorage<RequestContext>();

const counters = new Map<string, number>();
const gauges = new Map<string, number>();
const histograms = new Map<string, { count: number; sum: number; min: number; max: number }>();
const activeHttpRequestsByCompany = new Map<string, number>();

const SAFE_COMPANY_METRICS = String(process.env.METRICS_INCLUDE_COMPANY_ID || '1').trim() !== '0';

function sanitizeLabelValue(value: unknown) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .slice(0, 160);
}

function normalizeLabels(labels?: MetricLabels) {
  const safe: Record<string, string> = {};
  for (const [key, value] of Object.entries(labels || {})) {
    if (value === undefined || value === null || value === '') continue;
    if (key === 'companyId' && !SAFE_COMPANY_METRICS) continue;
    safe[key] = sanitizeLabelValue(value);
  }
  return safe;
}

function metricKey(name: string, labels?: MetricLabels) {
  const normalized = normalizeLabels(labels);
  const entries = Object.entries(normalized).sort(([a], [b]) => a.localeCompare(b));
  if (!entries.length) return name;
  return `${name}{${entries.map(([k, v]) => `${k}="${v}"`).join(',')}}`;
}

function metricKeyWithSuffix(key: string, suffix: string) {
  const labelStart = key.indexOf('{');
  if (labelStart < 0) return `${key}${suffix}`;
  return `${key.slice(0, labelStart)}${suffix}${key.slice(labelStart)}`;
}

function normalizeCompanyId(value: unknown) {
  const companyId = String(value || '').trim();
  if (!companyId || companyId.length > 80) return '';
  return /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(companyId) ? companyId : '';
}

function resolveCompanyIdFromPath(pathname: string) {
  const patterns = [
    /^\/api\/public\/(?:clinic|universal)\/queue\/([^/]+)/i,
    /^\/api\/public\/media\/([^/]+)/i,
    /^\/api\/public\/(?:agenda|avaliacao|cantina|varejo|midia)\/([^/]+)/i,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(pathname);
    const companyId = normalizeCompanyId(match?.[1] ? decodeURIComponent(match[1]) : '');
    if (companyId) return companyId;
  }
  return '';
}

export function resolveRequestCompanyId(req: Request) {
  const request = req as Request & {
    user?: { companyId?: string; company_id?: string };
  };
  const candidates = [
    request.user?.companyId,
    request.user?.company_id,
    (request.params as any)?.companyId,
    (request.params as any)?.company_id,
  ];
  for (const candidate of candidates) {
    const companyId = normalizeCompanyId(candidate);
    if (companyId) return companyId;
  }
  return resolveCompanyIdFromPath(String(req.originalUrl || req.url || '').split('?')[0]);
}

function normalizeHttpRoute(req: Request, companyId: string) {
  let route = String(req.originalUrl || req.url || '').split('?')[0] || '/unknown';
  if (companyId) {
    route = route.replace(new RegExp(`/${companyId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=/|$)`, 'gi'), '/:companyId');
  }
  route = route
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi, ':id')
    .replace(/\/\d+(?=\/|$)/g, '/:id');
  return route.slice(0, 180);
}

function serializeLogValue(value: unknown): unknown {
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Error) return { message: value.message, stack: value.stack };
  return value;
}

export function getCorrelationId() {
  return requestContext.getStore()?.correlationId || null;
}

export function getRequestCompanyId() {
  return requestContext.getStore()?.companyId || null;
}

export function setRequestCompanyId(companyIdRaw: string | null | undefined) {
  const companyId = normalizeCompanyId(companyIdRaw);
  const store = requestContext.getStore();
  if (store && companyId) store.companyId = companyId;
  return companyId || null;
}

export function withRequestObservability(req: Request, res: Response, next: NextFunction) {
  const incoming =
    String(req.headers['x-correlation-id'] || '').trim() ||
    String(req.headers['x-request-id'] || '').trim() ||
    randomUUID();
  res.setHeader('X-Correlation-Id', incoming);

  const startedAt = process.hrtime.bigint();
  const cpuStartedAt = process.cpuUsage();
  const memoryStartedAt = process.memoryUsage();
  const initialCompanyId = resolveRequestCompanyId(req);
  const initialKey = initialCompanyId || 'unknown';
  const active = (activeHttpRequestsByCompany.get(initialKey) || 0) + 1;
  activeHttpRequestsByCompany.set(initialKey, active);
  setGauge('tenant_http_active_requests', active, { companyId: initialKey });

  let recorded = false;
  const record = () => {
    if (recorded) return;
    recorded = true;

    const companyId = resolveRequestCompanyId(req) || requestContext.getStore()?.companyId || initialCompanyId || 'unknown';
    const route = normalizeHttpRoute(req, companyId === 'unknown' ? '' : companyId);
    const method = String(req.method || 'UNKNOWN').toUpperCase();
    const statusClass = `${Math.floor(Number(res.statusCode || 0) / 100) || 0}xx`;
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const cpu = process.cpuUsage(cpuStartedAt);
    const cpuSeconds = Math.max(0, cpu.user + cpu.system) / 1_000_000;
    const memoryEndedAt = process.memoryUsage();
    const rssDelta = Math.max(0, memoryEndedAt.rss - memoryStartedAt.rss);
    const heapDelta = Math.max(0, memoryEndedAt.heapUsed - memoryStartedAt.heapUsed);
    const requestBytes = Math.max(0, Number(req.headers['content-length'] || 0) || 0);
    const responseBytes = Math.max(0, Number(res.getHeader('content-length') || 0) || 0);
    const labels = { companyId, route, method, statusClass };

    incrementMetric('tenant_http_requests_total', labels);
    observeMetric('tenant_http_request_duration_ms', durationMs, { companyId, route, method });
    if (requestBytes) incrementMetric('tenant_http_request_bytes_total', { companyId, route }, requestBytes);
    if (responseBytes) incrementMetric('tenant_http_response_bytes_total', { companyId, route }, responseBytes);
    incrementMetric('tenant_cpu_time_estimated_seconds_total', { companyId, source: 'http' }, cpuSeconds);
    observeMetric('tenant_rss_delta_estimated_bytes', rssDelta, { companyId, source: 'http' });
    observeMetric('tenant_heap_delta_estimated_bytes', heapDelta, { companyId, source: 'http' });

    const current = Math.max(0, (activeHttpRequestsByCompany.get(initialKey) || 1) - 1);
    if (current === 0) activeHttpRequestsByCompany.delete(initialKey);
    else activeHttpRequestsByCompany.set(initialKey, current);
    setGauge('tenant_http_active_requests', current, { companyId: initialKey });
  };

  res.once('finish', record);
  res.once('close', record);
  requestContext.run(
    { correlationId: incoming, companyId: initialCompanyId || undefined, method: req.method, path: req.originalUrl },
    () => next(),
  );
}

export function logJson(level: LogLevel, message: string, fields: Record<string, unknown> = {}) {
  if (String(process.env.CLINIC_QUEUE_VERBOSE_LOGS || '1').trim() === '0' && level !== 'warn' && level !== 'error') {
    return;
  }
  const ctx = requestContext.getStore();
  const payload: Record<string, unknown> = {
    timestamp: new Date().toISOString(),
    level,
    message,
    correlationId: ctx?.correlationId || fields.correlationId || null,
    method: ctx?.method,
    path: ctx?.path,
  };

  for (const [key, value] of Object.entries(fields)) {
    payload[key] = serializeLogValue(value);
  }

  try {
    const line = JSON.stringify(payload);
    if (level === 'error') appLogger.error(line);
    else if (level === 'warn') appLogger.warn(line);
    else appLogger.log(line);
  } catch {
    appLogger.log(JSON.stringify({ timestamp: new Date().toISOString(), level: 'error', message: 'log_serialization_failed' }));
  }
}

export function incrementMetric(name: string, labels?: MetricLabels, amount = 1) {
  const key = metricKey(name, labels);
  counters.set(key, (counters.get(key) || 0) + amount);
}

export function setGauge(name: string, value: number, labels?: MetricLabels) {
  gauges.set(metricKey(name, labels), Number.isFinite(value) ? value : 0);
}

export function observeMetric(name: string, value: number, labels?: MetricLabels) {
  if (!Number.isFinite(value)) return;
  const key = metricKey(name, labels);
  const current = histograms.get(key);
  if (!current) {
    histograms.set(key, { count: 1, sum: value, min: value, max: value });
    return;
  }
  current.count += 1;
  current.sum += value;
  current.min = Math.min(current.min, value);
  current.max = Math.max(current.max, value);
}

export function renderPrometheusMetrics() {
  const lines: string[] = [];
  for (const [key, value] of counters) lines.push(`${key} ${value}`);
  for (const [key, value] of gauges) lines.push(`${key} ${value}`);
  for (const [key, value] of histograms) {
    lines.push(`${metricKeyWithSuffix(key, '_count')} ${value.count}`);
    lines.push(`${metricKeyWithSuffix(key, '_sum')} ${value.sum}`);
    lines.push(`${metricKeyWithSuffix(key, '_min')} ${value.min}`);
    lines.push(`${metricKeyWithSuffix(key, '_max')} ${value.max}`);
    lines.push(`${metricKeyWithSuffix(key, '_avg')} ${value.count ? value.sum / value.count : 0}`);
  }
  return `${lines.join('\n')}\n`;
}

export function observeDurationMs(name: string, startedAtMs: number, labels?: MetricLabels) {
  observeMetric(name, Date.now() - startedAtMs, labels);
}

export function recordSseConnection(companyId: string, active: number, channel = 'clinic_queue') {
  setGauge('sse_connections_by_company', active, { companyId, channel });
  setGauge('tenant_sse_connections_active', active, { companyId, channel });
}

export function recordSseTotalConnections(active: number) {
  setGauge('sse_connections_active', active);
}

export function recordWebSocketConnection(companyId: string, active: number, channel: string) {
  setGauge('tenant_websocket_connections_active', active, { companyId, channel });
}

export function recordR2Operation(params: {
  companyId: string;
  operation: 'upload' | 'download' | 'delete' | 'list' | 'head';
  status: 'success' | 'error' | 'aborted';
  bytes?: number;
  durationMs?: number;
}) {
  const labels = { companyId: normalizeCompanyId(params.companyId) || 'unknown', operation: params.operation, status: params.status };
  incrementMetric('tenant_r2_operations_total', labels);
  if (params.bytes && params.bytes > 0) {
    incrementMetric('tenant_r2_bytes_total', { companyId: labels.companyId, operation: params.operation }, params.bytes);
  }
  if (params.durationMs !== undefined) {
    observeMetric('tenant_r2_operation_duration_ms', params.durationMs, { companyId: labels.companyId, operation: params.operation });
  }
}

export function recordAiUsage(params: {
  companyId: string;
  provider: string;
  operation: string;
  status: 'success' | 'error';
  inputUnits?: number;
  outputUnits?: number;
  durationMs?: number;
}) {
  const companyId = normalizeCompanyId(params.companyId) || 'unknown';
  const labels = { companyId, provider: params.provider, operation: params.operation, status: params.status };
  incrementMetric('tenant_ai_requests_total', labels);
  if (params.inputUnits && params.inputUnits > 0) incrementMetric('tenant_ai_input_units_total', { companyId, provider: params.provider }, params.inputUnits);
  if (params.outputUnits && params.outputUnits > 0) incrementMetric('tenant_ai_output_units_total', { companyId, provider: params.provider }, params.outputUnits);
  if (params.durationMs !== undefined) observeMetric('tenant_ai_request_duration_ms', params.durationMs, { companyId, provider: params.provider, operation: params.operation });
}

export function recordWhatsAppUsage(params: {
  companyId: string;
  direction: 'inbound' | 'outbound';
  provider: string;
  type: string;
  status: 'success' | 'error' | 'deduped';
  bytes?: number;
}) {
  const companyId = normalizeCompanyId(params.companyId) || 'unknown';
  incrementMetric('tenant_whatsapp_messages_total', {
    companyId,
    direction: params.direction,
    provider: params.provider,
    type: params.type,
    status: params.status,
  });
  if (params.bytes && params.bytes > 0) {
    incrementMetric('tenant_whatsapp_bytes_total', { companyId, direction: params.direction, provider: params.provider }, params.bytes);
  }
}
