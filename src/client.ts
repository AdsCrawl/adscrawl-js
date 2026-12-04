import {
  AdsCrawlAPIError, AdsCrawlConnectionError, AdsCrawlResponseError, AdsCrawlTimeoutError,
  collectSecrets, isRecord, redact,
} from './errors.js';
import type {
  AdsCrawlOptions, Article, CdpSession, CdpVersion, CloudBrowser, CloudBrowserList,
  CloudBrowserRunResult, ContentOptions, CreatedCloudBrowser, CreateCloudBrowserOptions,
  CreateSessionOptions, ExtractionResult, HtmlOptions, InspectionResult, LaunchedCloudBrowser,
  LaunchCloudBrowserOptions, ListCloudBrowsersOptions, LiveToken, OkResult, RequestOptions,
  ScreenshotOptions, SessionList, SpaOptions, StartCloudBrowserOptions, TemplateList,
  CaptureFormat, CaptureResult, ScreenshotResult, UpdateCloudBrowserOptions, CloudCdpEndpoint,
  CloudFileLease, CloudUploadedFile, CloudDownloads, SimilarSitesOptions, SimilarSitesResult,
} from './types.js';

type Guard = (value: unknown) => boolean;
const record: Guard = isRecord;
const ok: Guard = (v) => isRecord(v) && v.ok === true;
const session: Guard = (v) => isRecord(v) && typeof v.sessionId === 'string'
  && typeof v.expiresAt === 'string' && typeof v.cdpBaseUrl === 'string';
const runtime: Guard = (v) => isRecord(v) && ['starting', 'running', 'stopping', 'stopped'].includes(String(v.status));
const runResult: Guard = (v) => ok(v) && isRecord(v) && runtime(v.runtime);
const cloud: Guard = (v) => isRecord(v) && typeof v.id === 'string' && runtime(v.runtime);
const page: Guard = (v) => isRecord(v) && typeof v.url === 'string' && typeof v.title === 'string';

function env(key: string): string | undefined {
  return (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.[key];
}
function deadline(value: number): number {
  if (!Number.isInteger(value) || value <= 0 || value > 2_147_483_647) {
    throw new TypeError('timeoutMs must be a positive integer no greater than 2147483647.');
  }
  return value;
}
function idPath(id: string): string {
  if (typeof id !== 'string' || !id.trim() || id === '.' || id === '..') throw new TypeError('A non-empty resource id is required.');
  return encodeURIComponent(id);
}
function validateRouting(body: unknown): void {
  if (!isRecord(body)) return;
  if (body.proxy !== undefined && body.countryCode !== undefined) throw new TypeError('proxy and countryCode cannot be combined.');
  if (isRecord(body.browserSettings)) validateRouting(body.browserSettings);
}

export class AdsCrawl {
  #apiKey: string;
  #baseURL: string;
  #fetch: typeof globalThis.fetch;
  #timeoutMs: number;

  constructor(options: AdsCrawlOptions = {}) {
    const apiKey = options.apiKey ?? env('ADSCRAWL_API_KEY');
    if (typeof apiKey !== 'string' || !apiKey.trim()) throw new TypeError('Set ADSCRAWL_API_KEY or pass apiKey to AdsCrawl.');
    if (/[\r\n]/.test(apiKey)) throw new TypeError('apiKey must not contain line breaks.');
    this.#apiKey = apiKey.trim();
    let url: URL;
    try { url = new URL(options.baseURL ?? env('ADSCRAWL_BASE_URL') ?? env('ADSCRAWL_API_URL') ?? 'https://api.adscrawl.net'); }
    catch { throw new TypeError('baseURL must be a valid HTTP(S) URL.'); }
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
      throw new TypeError('baseURL must be an HTTP(S) URL without credentials, query, or fragment.');
    }
    this.#baseURL = url.toString().replace(/\/+$/, '');
    const fetcher = options.fetch ?? globalThis.fetch;
    if (typeof fetcher !== 'function') throw new TypeError('A fetch implementation is required (Node.js 20+).');
    this.#fetch = fetcher.bind(globalThis);
    this.#timeoutMs = deadline(options.timeoutMs ?? 160_000);
  }

  html(params: HtmlOptions & { formats: CaptureFormat[] }, options?: RequestOptions): Promise<CaptureResult>;
  html(params: HtmlOptions & { contentMode: 'json' }, options?: RequestOptions): Promise<Article>;
  html(params: HtmlOptions & { contentMode?: 'html' | 'markdown'; formats?: never }, options?: RequestOptions): Promise<string>;
  html(params: HtmlOptions, options?: RequestOptions): Promise<string | Article | CaptureResult>;
  async html(params: HtmlOptions, options: RequestOptions = {}): Promise<string | Article | CaptureResult> {
    if (params.formats !== undefined && params.contentMode !== undefined) throw new TypeError('formats and contentMode cannot be combined.');
    if (params.contentMode === 'json' || params.formats !== undefined) return this.#json('POST', '/html', params, options);
    return this.#request('POST', '/html', params, options, async (response) => {
      const text = await response.text();
      if (!text.trim()) throw new AdsCrawlResponseError('AdsCrawl returned empty page content.');
      return text;
    });
  }
  capture(params: ContentOptions & { formats: CaptureFormat[]; fullPage?: boolean }, options?: RequestOptions): Promise<CaptureResult> {
    return this.html(params, options);
  }
  markdown(params: ContentOptions, options?: RequestOptions): Promise<string> {
    return this.html({ ...params, contentMode: 'markdown' }, options);
  }
  json(params: ContentOptions, options?: RequestOptions): Promise<Article> {
    return this.html({ ...params, contentMode: 'json' }, options);
  }
  /** @deprecated Use json(); extracted fields depend on the page and instructions. */
  article(params: ContentOptions, options?: RequestOptions): Promise<Article> { return this.json(params, options); }
  screenshotUrl(params: ScreenshotOptions, options: RequestOptions = {}): Promise<ScreenshotResult> {
    return this.#json('POST', '/screenshot', params, options,
      (v) => isRecord(v) && typeof v.screenshot === 'string');
  }
  async screenshot(params: ScreenshotOptions, options: RequestOptions = {}): Promise<Uint8Array> {
    const result = await this.screenshotUrl(params, options);
    let url: URL;
    try { url = new URL(result.screenshot); } catch { throw new AdsCrawlResponseError('Invalid screenshot URL.'); }
    if (url.protocol !== 'https:' || url.username || url.password) throw new AdsCrawlResponseError('Invalid screenshot URL.');
    return this.#request('GET', '', undefined, options, async (response) => {
      const bytes = await readBytes(response, 8 * 1024 * 1024);
      if (![137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => bytes[i] === byte)) throw new AdsCrawlResponseError('AdsCrawl returned an invalid PNG screenshot.');
      return bytes;
    }, false, [result.screenshot], { absoluteURL: url.href });
  }
  similarSites(params: SimilarSitesOptions, options: RequestOptions = {}): Promise<SimilarSitesResult> {
    if (params.limit !== undefined && (!Number.isInteger(params.limit) || params.limit < 1 || params.limit > 20)) throw new TypeError('limit must be an integer from 1 to 20.');
    return this.#json('POST', '/similar-sites', params, options,
      (v) => isRecord(v) && isRecord(v.target) && Array.isArray(v.candidates)
        && v.candidates.every((c) => isRecord(c) && typeof c.url === 'string'));
  }

  readonly spa = {
    templates: (options: RequestOptions = {}): Promise<TemplateList> =>
      this.#json('GET', '/spa-extract/templates', undefined, options, (v) => isRecord(v)
        && Array.isArray(v.templates) && v.templates.every((t) => isRecord(t) && typeof t.id === 'string' && typeof t.name === 'string')),
    extract: <T = Record<string, unknown>>(params: SpaOptions, options: RequestOptions = {}): Promise<ExtractionResult<T>> =>
      this.#json('POST', '/spa-extract', { ...params, mode: 'extract' }, options, (v) => isRecord(v)
        && v.mode === 'extract' && page(v.page) && isRecord(v.data) && Array.isArray(v.missingFields)),
    inspect: (params: SpaOptions, options: RequestOptions = {}): Promise<InspectionResult> =>
      this.#json('POST', '/spa-extract', { ...params, mode: 'inspect' }, options, (v) => isRecord(v)
        && v.mode === 'inspect' && page(v.page) && isRecord(v.candidates) && isRecord(v.suggestedPlan)),
  };

  readonly cdp = {
    create: (params: CreateSessionOptions = {}, options: RequestOptions = {}): Promise<CdpSession> =>
      this.#json('POST', '/cdp/sessions', params, options, session),
    list: (options: RequestOptions = {}): Promise<SessionList> =>
      this.#json('GET', '/cdp/sessions', undefined, options, (v) => ok(v) && isRecord(v) && Array.isArray(v.data) && v.data.every(session)),
    close: (sessionId: string, options: RequestOptions = {}): Promise<OkResult> =>
      this.#json('DELETE', `/cdp/sessions/${idPath(sessionId)}`, undefined, options, ok),
    getVersion: (value: CdpSession, options: RequestOptions = {}): Promise<CdpVersion> => {
      let url: URL;
      try { url = new URL(value.cdpBaseUrl); }
      catch { throw new TypeError('The session must contain a valid cdpBaseUrl.'); }
      const expected = new URL(`${this.#baseURL}/cdp/sessions/${idPath(value.sessionId)}`);
      if (url.origin !== expected.origin || url.pathname.replace(/\/$/, '') !== expected.pathname
        || url.username || url.password || !url.searchParams.get('token')) {
        throw new TypeError('cdpBaseUrl must belong to this API origin and session and include a data token.');
      }
      const token = url.searchParams.get('token')!;
      const path = `/cdp/sessions/${idPath(value.sessionId)}/json/version?${new URLSearchParams({ token })}`;
      return this.#json('GET', path, undefined, options, (v) => isRecord(v)
        && typeof v.webSocketDebuggerUrl === 'string' && typeof v.Browser === 'string', false, [token]);
    },
    liveToken: (sessionId: string, options: RequestOptions = {}): Promise<LiveToken> => {
      idPath(sessionId);
      return this.#json('POST', '/cdp/live-token', { sessionId }, options, (v) => ok(v)
        && isRecord(v) && typeof v.controlUrl === 'string' && typeof v.expiresAt === 'number');
    },
  };

  /** Saved profiles. Closing CDP or Live does not stop the runtime. */
  readonly cloudBrowsers = {
    list: (params: ListCloudBrowsersOptions = {}, options: RequestOptions = {}): Promise<CloudBrowserList> => {
      const query = new URLSearchParams();
      if (params.page !== undefined) query.set('page', String(params.page));
      if (params.pageSize !== undefined) query.set('pageSize', String(params.pageSize));
      for (const key of ['remark', 'status', 'region'] as const) if (params[key] !== undefined) query.set(key, params[key]!);
      for (const id of params.id ?? []) query.append('id', id);
      return this.#json('GET', `/cloud-browsers${query.size ? `?${query}` : ''}`, undefined, options,
        (v) => ok(v) && isRecord(v) && Array.isArray(v.data) && v.data.every(cloud)
          && isRecord(v.pagination) && typeof v.limit === 'number'
          && typeof v.runningLimit === 'number' && typeof v.runningCount === 'number');
    },
    create: (params: CreateCloudBrowserOptions = {}, options: RequestOptions = {}): Promise<CreatedCloudBrowser> =>
      this.#json('POST', '/cloud-browsers', params, options, (v) => ok(v) && isRecord(v) && typeof v.id === 'string'),
    get: (id: string, options: RequestOptions = {}): Promise<CloudBrowser> =>
      this.#json('GET', `/cloud-browsers/${idPath(id)}`, undefined, options, cloud),
    update: (id: string, params: UpdateCloudBrowserOptions, options: RequestOptions = {}): Promise<OkResult> =>
      this.#json('PATCH', `/cloud-browsers/${idPath(id)}`, params, options, ok),
    delete: (id: string, options: RequestOptions = {}): Promise<OkResult> =>
      this.#json('DELETE', `/cloud-browsers/${idPath(id)}`, undefined, options, ok),
    start: (id: string, params: StartCloudBrowserOptions = {}, options: RequestOptions = {}): Promise<CloudBrowserRunResult> => {
      if ('proxy' in params || 'cookies' in params || 'fingerprint' in params) throw new TypeError('Save proxy, cookies and fingerprint in browserSettings using create/update before start.');
      return this.#json('POST', `/cloud-browsers/${idPath(id)}/start`, params, options, runResult);
    },
    stop: (id: string, options: RequestOptions = {}): Promise<CloudBrowserRunResult> =>
      this.#json('POST', `/cloud-browsers/${idPath(id)}/stop`, undefined, options, runResult),
    /** @deprecated Removed endpoint. Create a saved profile, then start(id). */
    launch: (_params: LaunchCloudBrowserOptions, _options: RequestOptions = {}): Promise<LaunchedCloudBrowser> => {
      throw new TypeError('Cloud browser launch was removed (CLOUD_BROWSER_LAUNCH_REMOVED). Use create(), then start(id).');
    },
    cdpEndpoint: (id: string, sessionId: string, options: RequestOptions = {}): Promise<CloudCdpEndpoint> =>
      this.#json('GET', `${filePath(id, sessionId)}/cdp-endpoint`, undefined, options,
        (v) => ok(v) && isRecord(v) && typeof v.webSocketDebuggerUrl === 'string'),
    uploadFile: (id: string, sessionId: string, lease: CloudFileLease, name: string, bytes: Uint8Array, options: RequestOptions = {}): Promise<CloudUploadedFile> => {
      const length = new TextEncoder().encode(name).length;
      if (!length || length > 240 || name.trim() !== name || name === '.' || name === '..' || /[\/\\\x00-\x1f\x7f]/.test(name)) throw new TypeError('Invalid upload filename.');
      if (bytes.byteLength > 32 * 1024 * 1024) throw new TypeError('Upload exceeds 32 MiB.');
      return this.#json('POST', `${filePath(id, sessionId)}/files`, undefined, options,
        (v) => isRecord(v) && typeof v.fileId === 'string' && typeof v.size === 'number', true, Object.values(lease),
        { headers: { ...leaseHeaders(lease), 'X-Cloud-File-Name': encodeURIComponent(name), 'content-type': 'application/octet-stream', 'content-length': String(bytes.byteLength) }, rawBody: bytes });
    },
    listDownloads: (id: string, sessionId: string, lease: CloudFileLease, options: RequestOptions = {}): Promise<CloudDownloads> =>
      this.#json('GET', `${filePath(id, sessionId)}/downloads`, undefined, options,
        (v) => isRecord(v) && Array.isArray(v.downloads), true, Object.values(lease), { headers: leaseHeaders(lease) }),
    downloadFile: (id: string, sessionId: string, fileId: string, lease: CloudFileLease, options: RequestOptions = {}): Promise<Uint8Array> =>
      this.#request('GET', `${filePath(id, sessionId)}/downloads/${idPath(fileId)}/content`, undefined, options,
        (response) => readBytes(response, 128 * 1024 * 1024), true, Object.values(lease), { headers: leaseHeaders(lease) }),
  };

  #json<T>(method: string, path: string, body: unknown, options: RequestOptions, guard: Guard = record,
    authenticate = true, secrets: string[] = [], extra: TransportExtras = {}): Promise<T> {
    return this.#request(method, path, body, options, async (response) => {
      let value: unknown;
      try { value = await response.json(); }
      catch (error) {
        if (error instanceof SyntaxError) throw new AdsCrawlResponseError('AdsCrawl returned invalid JSON.');
        throw error;
      }
      if (!guard(value)) throw new AdsCrawlResponseError('AdsCrawl returned an unexpected JSON response shape.');
      return value as T;
    }, authenticate, secrets, extra);
  }

  async #request<T>(method: string, path: string, body: unknown, options: RequestOptions,
    decode: (response: Response) => Promise<T>, authenticate = true, additionalSecrets: string[] = [], extra: TransportExtras = {}): Promise<T> {
    validateRouting(body);
    const timeoutMs = deadline(options.timeoutMs ?? this.#timeoutMs);
    options.signal?.throwIfAborted();
    const controller = new AbortController();
    const onAbort = () => controller.abort(options.signal?.reason);
    options.signal?.addEventListener('abort', onAbort, { once: true });
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
    const secrets = [this.#apiKey, ...collectSecrets(body), ...additionalSecrets];
    try {
      const headers: Record<string, string> = { 'user-agent': 'adscrawl-js', ...extra.headers };
      if (authenticate) headers['x-api-key'] = this.#apiKey;
      const init: RequestInit = { method, headers, signal: controller.signal, redirect: 'error' };
      if (body !== undefined) {
        headers['content-type'] = 'application/json';
        init.body = JSON.stringify(body);
      }
      if (extra.rawBody !== undefined) init.body = extra.rawBody.slice().buffer as ArrayBuffer;
      const response = await this.#fetch(extra.absoluteURL ?? `${this.#baseURL}${path}`, init);
      if (!response.ok) {
        const text = await response.text();
        let value: unknown = text;
        try { value = JSON.parse(text); } catch { /* Some gateways return plain text. */ }
        const safeHeaders = new Headers();
        for (const name of ['x-trace-id', 'x-request-id']) {
          const value = response.headers.get(name);
          if (value !== null) safeHeaders.set(name, String(redact(value, secrets)));
        }
        throw new AdsCrawlAPIError(response.status, redact(value, secrets), safeHeaders);
      }
      return await decode(response);
    } catch (error) {
      if (timedOut) throw new AdsCrawlTimeoutError(timeoutMs);
      if (options.signal?.aborted) throw options.signal.reason ?? new DOMException('Request aborted', 'AbortError');
      if (error instanceof AdsCrawlAPIError || error instanceof AdsCrawlResponseError) throw error;
      throw new AdsCrawlConnectionError();
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onAbort);
    }
  }
}

interface TransportExtras { absoluteURL?: string; headers?: Record<string, string>; rawBody?: Uint8Array }
function filePath(id: string, sessionId: string): string { return `/cloud-browsers/${idPath(id)}/sessions/${idPath(sessionId)}`; }
function leaseHeaders(lease: CloudFileLease): Record<string, string> {
  if (!lease.cdpToken || /[\r\n]/.test(lease.cdpToken) || !/^[a-f0-9]{32}$/.test(lease.connectionId) || !/^[a-f0-9]{32}$/.test(lease.leaseId)) throw new TypeError('Invalid CDP file lease.');
  return { 'X-Cloud-CDP-Token': lease.cdpToken, 'X-Cloud-CDP-Connection': lease.connectionId, 'X-Cloud-CDP-Lease': lease.leaseId };
}
async function readBytes(response: Response, limit: number): Promise<Uint8Array> {
  if (Number(response.headers.get('content-length')) > limit) { await response.body?.cancel(); throw new AdsCrawlResponseError('Download exceeds size limit.'); }
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) { await reader.cancel(); throw new AdsCrawlResponseError('Download exceeds size limit.'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
  return result;
}
