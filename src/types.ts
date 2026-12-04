export interface RequestOptions {
  /** HTTP deadline per request, including reading the body. Default: 160 seconds. */
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface AdsCrawlOptions {
  /** Defaults to ADSCRAWL_API_KEY in Node.js. Keep it on the server. */
  apiKey?: string;
  /** Defaults to ADSCRAWL_BASE_URL, ADSCRAWL_API_URL, or https://api.adscrawl.net. */
  baseURL?: string;
  timeoutMs?: number;
  /** Optional fetch implementation for testing or custom networking. */
  fetch?: typeof globalThis.fetch;
}

export type WaitUntil = 'load' | 'domcontentloaded' | 'networkidle';
export interface Viewport { width: number; height: number }
export interface Geolocation { latitude: number; longitude: number }

type ProxyAddress =
  | { server: string; protocol?: never; host?: never; port?: never }
  | { server?: never; protocol: 'http' | 'socks5'; host: string; port: number | string };
type ProxyCredentials =
  | { username: string; password: string }
  | { username?: never; password?: never };
export type Proxy = ProxyAddress & ProxyCredentials;

/** Custom and managed proxies are mutually exclusive. */
export type Routing =
  | { proxy: Proxy; countryCode?: never }
  | { proxy?: never; countryCode?: string };

export interface Fingerprint {
  webRtc?: 'forward' | 'real' | 'disabled';
  webGl?: 'random' | 'real';
  webGpu?: 'random' | 'real' | 'disabled';
  webGlImage?: 'random' | 'real';
  canvas?: 'random' | 'real';
  audioContext?: 'random' | 'real';
  clientRects?: 'random' | 'real';
  speechVoices?: 'random' | 'real';
  fonts?: 'random' | 'real';
  hardware?: 'random' | 'real';
  /** Legacy explicit hardware overrides accepted by cloud browser runtimes (1–64). */
  hardwareConcurrency?: number;
  deviceMemory?: number;
  doNotTrack?: 'random' | 'enabled' | 'disabled';
}

export interface Cookie {
  name: string;
  value: string;
  domain: string;
  path?: string;
  secure?: boolean | string | number;
  httpOnly?: boolean | string | number;
  hostOnly?: boolean | string | number;
  sameSite?: string;
  session?: boolean | string | number;
  expirationDate?: number;
  expires?: number;
  expiry?: number;
}

export type BrowserSettings = Routing & {
  viewport?: Viewport;
  locale?: string;
  timezoneId?: string;
  geolocation?: Geolocation;
  userAgent?: string;
  userAgentMode?: 'custom' | 'random';
  userAgentOs?: 'windows' | 'macos';
  fingerprint?: Fingerprint;
  cookies?: Cookie[];
};

export type PageOptions = BrowserSettings & {
  url: string;
  waitUntil?: WaitUntil;
  /** Server navigation/task timeout, separate from RequestOptions.timeoutMs. */
  timeoutMs?: number;
  timeout?: number;
};

export type ContentMode = 'html' | 'markdown' | 'json';
export type JsonObject = Record<string, unknown>;
export type CaptureFormat = ContentMode | 'screenshot' | { type: 'json'; prompt?: string; schema?: JsonObject };
export type ContentOptions = PageOptions & {
  selector?: string;
  extractionMode?: 'page' | 'article';
  onlyMainContent?: boolean;
  maxAge?: number;
  storeInCache?: boolean;
};
export type HtmlOptions = ContentOptions & { fullPage?: boolean } & (
  | { contentMode?: ContentMode; formats?: never }
  | { contentMode?: never; formats: CaptureFormat[] }
);
export interface CaptureResult extends JsonObject { html?: string; markdown?: string; json?: JsonObject; screenshot?: string }
export interface ScreenshotResult { screenshot: string }
export type ScreenshotOptions = PageOptions & { fullPage?: boolean; selector?: string };

/** @deprecated JSON extraction has no fixed article schema. Use JsonObject. */
export type Article = JsonObject;

export interface WaitFor { selector?: string; text?: string; timeoutMs?: number }
export type Action =
  | { type: 'wait'; milliseconds: number }
  | { type: 'waitForSelector'; selector: string; timeoutMs?: number }
  | { type: 'click'; selector: string }
  | { type: 'fill'; selector: string; value: string }
  | { type: 'press'; selector: string; key: string }
  | { type: 'scroll'; selector?: string; x?: number; y?: number };

export type Field = (
  | { source: 'dom'; selector: string; value?: 'text' | 'html'; attribute?: never; multiple?: boolean }
  | { source: 'dom'; selector: string; value: 'attribute'; attribute: string; multiple?: boolean }
  | { source: 'network'; urlIncludes: string; path: string }
) & {
  parse?: 'string' | 'number' | 'integer' | 'boolean' | 'json';
  regex?: string;
  required?: boolean;
};

export type SpaOptions = BrowserSettings & {
  url?: string;
  keyword?: string;
  template?: string;
  parameters?: Record<string, unknown>;
  waitUntil?: WaitUntil;
  waitFor?: WaitFor;
  actions?: Action[];
  fields?: Record<string, Field>;
  schema?: Record<string, string | Field> | { properties: Record<string, string | Field> };
  timeoutMs?: number;
};

export interface ExtractionResult<T = Record<string, unknown>> {
  mode: 'extract';
  page: { url: string; title: string };
  /** A generic describes expected data; it does not validate that data at runtime. */
  data: T;
  missingFields: string[];
  source?: 'sunbrowser' | 'cache';
  cached?: boolean;
  stale?: boolean;
  collectedAt?: string;
  attempts?: number;
}
export interface InspectionResult {
  mode: 'inspect';
  page: { url: string; title: string };
  candidates: { dom: Record<string, unknown>; network: unknown[] };
  suggestedPlan: { fields: Record<string, Field>; schema: Record<string, unknown> };
}
export interface ExtractionTemplate {
  id: string;
  name: string;
  description: string;
  urlPattern: string;
  exampleUrl: string;
  version: number;
  updatedAt: string;
  outputFields: string[];
  waitUntil?: WaitUntil;
  input?: { type: string; example: string; urlTemplate?: string };
  catalog?: { category: string; featured: boolean; keywords: string[] };
}
export interface TemplateList { templates: ExtractionTemplate[] }

export interface CreateSessionOptions {
  idleTimeoutMs?: number;
  maxSessionMs?: number;
  browserSettings?: BrowserSettings;
}
export interface CdpSession {
  sessionId: string;
  expiresAt: string;
  /** Token-bearing URL. Pass directly to Playwright connectOverCDP. Do not log. */
  cdpBaseUrl: string;
}
export interface SessionList { ok: true; data: CdpSession[] }
export interface CdpVersion {
  Browser: string;
  'Protocol-Version': string;
  'User-Agent': string;
  'V8-Version': string;
  'WebKit-Version': string;
  webSocketDebuggerUrl: string;
}
export interface LiveToken {
  ok: true;
  /** Single-use control token URL, valid for 30 seconds. Do not log. */
  controlUrl: string;
  /** Unix milliseconds. */
  expiresAt: number;
}
export interface OkResult { ok: true }

export interface CloudRuntime {
  runtimeKind?: 'neko' | 'worker_cdp';
  status: 'starting' | 'running' | 'stopping' | 'stopped';
  sessionId?: string;
  expiresAt?: string | null;
  idleExpiresAt?: string | null;
  /** Requires the profile owner's login session; closing it does not stop billing. */
  connectUrl?: string | null;
  cdpBaseUrl?: string | null;
}
export interface CloudBrowser {
  id: string;
  source?: 'manual' | 'launch';
  deleteOnStop?: boolean;
  remark: string;
  browserSettings?: BrowserSettings;
  proxyDisplayIp?: string | null;
  proxyDisplayRegion?: string | null;
  lastOpenedAt: string | null;
  updatedAt: string;
  runtime: CloudRuntime;
  traceId?: string;
  deleted?: boolean;
}
export interface CloudBrowserList {
  ok: true;
  data: CloudBrowser[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
  limit: number;
  runningLimit: number;
  runningCount: number;
  traceId?: string;
}
export interface ListCloudBrowsersOptions {
  page?: number; pageSize?: number; remark?: string; status?: CloudRuntime['status']; region?: string; id?: string[];
}
export interface CreateCloudBrowserOptions { remark?: string; browserSettings?: BrowserSettings }
export interface UpdateCloudBrowserOptions extends CreateCloudBrowserOptions {
  /** Replaces the saved login list. An empty list clears it. */
  accounts?: { domainName: string; username: string; password?: string }[];
}
export interface CreatedCloudBrowser { ok: true; id: string; traceId?: string }
export interface StartCloudBrowserOptions {
  includeCdp?: boolean;
  apiKeyId?: string;
}
/** @deprecated The launch endpoint was removed. Create a profile, then start it. */
export interface LaunchCloudBrowserOptions extends StartCloudBrowserOptions {
  proxy?: Proxy;
  tabs?: (string | { url: string; active?: boolean })[];
}
export interface CloudBrowserRunResult {
  ok: true;
  /** stopping means shutdown is pending; query until stopped. */
  runtime: CloudRuntime;
  source?: 'manual' | 'launch';
  deleteOnStop?: boolean;
  deleted?: boolean;
  traceId?: string;
  cdpErrorCode?: string;
}
export interface LaunchedCloudBrowser extends CloudBrowserRunResult {
  id: string;
  source: 'launch';
  deleteOnStop: false;
}

export interface CloudCdpEndpoint { ok: true; webSocketDebuggerUrl: string }
/** Obtain on the same root CDP connection with AdsCrawl.getFileLease; keep it open. */
export interface CloudFileLease { cdpToken: string; connectionId: string; leaseId: string }
export interface CloudUploadedFile { fileId: string; name: string; size: number }
export interface CloudDownload { id: string; name: string; size: number; status: 'inProgress' | 'completed' | 'canceled' }
export interface CloudDownloads { downloads: CloudDownload[] }
export interface SimilarSitesOptions { url: string; limit?: number; countryCode?: string; timeoutMs?: number }
export interface SimilarSite { url: string; score?: number; metadata?: JsonObject; [key: string]: unknown }
export interface SimilarSitesResult { target: JsonObject; candidates: SimilarSite[]; [key: string]: unknown }
