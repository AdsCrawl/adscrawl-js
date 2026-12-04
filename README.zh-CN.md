<p align="center">
  <a href="https://www.adscrawl.net/?utm_source=github&utm_medium=sdk&utm_campaign=adscrawl-js">
    <img src="./assets/adscrawl-logo.svg" alt="AdsCrawl" width="360" />
  </a>
</p>

<p align="center"><strong>真实浏览器 · 结构化提取 · 截图与自动化</strong></p>

<h1 align="center">JavaScript / TypeScript SDK</h1>

用几行代码把网页转换为 HTML、Markdown、结构化数据或 PNG 截图。需要点击、输入和登录流程时，可连接远程浏览器，使用 Playwright 或 Puppeteer。

[官网](https://www.adscrawl.net/zh/?utm_source=github&utm_medium=sdk&utm_campaign=adscrawl-js) · [API 文档](https://www.adscrawl.net/docs/) · [获取 API key](https://app.adscrawl.net/register/?utm_source=npm&utm_medium=sdk&utm_campaign=adscrawl-js) · [English](./README.md)

支持 Node.js 20+、TypeScript、ESM 和 CommonJS，零运行时依赖。


> 本分支面向 0.2.0；注册表发布前请从此仓库构建/安装。已发布的 0.1.0 不支持最新截图、JSON 与云浏览器契约。详情见 [迁移说明](./MIGRATION.md)。

## 安装与快速开始

```bash
npm install adscrawl
```

在服务端环境变量中设置 `ADSCRAWL_API_KEY`：

以下每段示例均包含独立的导入和客户端初始化，可分别复制到 ES module 文件或 TypeScript 项目中使用。

```ts
import AdsCrawl from 'adscrawl';

const client = new AdsCrawl();
const markdown = await client.markdown({
  url: 'https://www.adscrawl.net',
  waitUntil: 'domcontentloaded',
});
console.log(markdown);
```

也可以使用 `new AdsCrawl({ apiKey: process.env.ADSCRAWL_API_KEY })`。API key 应保存在服务端，避免进入前端打包文件。

## 常用功能

```ts
import { writeFile } from 'node:fs/promises';
import AdsCrawl from 'adscrawl';

const client = new AdsCrawl();
const html = await client.html({ url: 'https://www.adscrawl.net' });
console.log(html);
const article = await client.json({ url: 'https://www.adscrawl.net' });
console.log(article);

const png = await client.screenshot({
  url: 'https://www.adscrawl.net',
  viewport: { width: 1440, height: 900 },
  fullPage: true,
});
await writeFile('page.png', png);

const { templates } = await client.spa.templates();
console.log(templates);
const result = await client.spa.extract({
  template: 'google-trends-explore',
  keyword: 'playwright,puppeteer',
});
console.log(result.data);
```

`html()` 默认为 HTML 字符串；指定 `contentMode: 'markdown'` 返回 Markdown，指定 `'json'` 返回字段由页面决定的 JSON 对象。截图返回 `Uint8Array`。`selector` 可用于提取或截图单个元素。网页接口支持视口、语言、时区、Cookie、指纹和 User-Agent 设置；`countryCode` 与自定义 `proxy` 不能同时传入。

## Proxy 与指纹参数：BrowserScan 截图

AdsCrawl 使用真实浏览器渲染网页，可同时配置代理网络和浏览器指纹。随机指纹会生成操作系统、GPU、硬件、字体等信号相互协调的浏览器环境。该浏览器爬取示例已验证能正常访问、渲染并截图 [BrowserScan](https://www.browserscan.net/)、[Pixelscan](https://pixelscan.net/) 和 [IPhey](https://iphey.com/) 等指纹检测网站，你可以直接查看模拟浏览器的实际环境。

以下完整示例访问 BrowserScan，并将 API 返回的 PNG 保存为 `browserscan.png`。只设置 `ADSCRAWL_API_KEY` 即可运行，默认使用 `GLOBAL` 托管代理。演示自定义 `proxy` 时，将 `ADSCRAWL_PROXY_SERVER` 设置为带端口的 `http://` 或 `socks5://` 代理地址；如需认证，同时设置 `ADSCRAWL_PROXY_USERNAME` 和 `ADSCRAWL_PROXY_PASSWORD`。凭证通过环境变量读取。

```ts
import { writeFile } from 'node:fs/promises';
import AdsCrawl from 'adscrawl';

const client = new AdsCrawl();
const server = process.env.ADSCRAWL_PROXY_SERVER;
const username = process.env.ADSCRAWL_PROXY_USERNAME;
const password = process.env.ADSCRAWL_PROXY_PASSWORD;
if (Boolean(username) !== Boolean(password)) {
  throw new Error('Set both proxy username and password, or neither.');
}
if (!server && (username || password)) {
  throw new Error('Set ADSCRAWL_PROXY_SERVER when supplying proxy credentials.');
}
const routing = server
  ? { proxy: username && password ? { server, username, password } : { server } }
  : { countryCode: 'GLOBAL' };

const png = await client.screenshot({
  url: 'https://www.browserscan.net/',
  ...routing,
  viewport: { width: 1440, height: 900 },
  fullPage: true,
  waitUntil: 'networkidle',
  timeoutMs: 60_000,
  userAgentMode: 'random',
  userAgentOs: 'windows',
  fingerprint: {
    webRtc: 'forward',
    webGl: 'random',
    webGpu: 'random',
    webGlImage: 'random',
    canvas: 'random',
    audioContext: 'random',
    clientRects: 'random',
    speechVoices: 'random',
    fonts: 'random',
    hardware: 'random',
    doNotTrack: 'random',
  },
}, { timeoutMs: 100_000 });

const output = 'browserscan.png';
await writeFile(output, png);
console.log(`Saved fingerprint-check screenshot to ${output}`);
```

`webRtc: 'forward'` 使用代理出口地址；`random` 生成协调的指纹配置。示例不固定语言和时区，避免指定与实际代理出口不一致的地区。自定义 `proxy` 与托管代理 `countryCode` 不能同时传入。

在本仓库中，设置 API key 后运行：

```bash
npm ci
npm run build
node examples/fingerprint.mjs
```

也可对另外两个检测网站保存截图：

```bash
node examples/fingerprint.mjs https://pixelscan.net/ pixelscan.png
node examples/fingerprint.mjs https://iphey.com/ iphey.png
```

这个演示展示了真实浏览器访问指纹检测网站并渲染截图的能力。打开返回的 PNG，可以直接查看模拟浏览器的指纹环境。部分网站需要点击才会启动完整扫描，可使用 CDP 会话完成交互。这里的“通过”指正常访问并渲染页面，具体指纹评分以网站显示为准。

## Playwright 远程浏览器

单独安装 `playwright-core` 后：

```bash
npm install adscrawl playwright-core
```

```ts
import { chromium } from 'playwright-core';
import AdsCrawl from 'adscrawl';

const client = new AdsCrawl();
const session = await client.cdp.create();
try {
  const browser = await chromium.connectOverCDP(session.cdpBaseUrl);
  const context = browser.contexts()[0] ?? await browser.newContext();
  const page = context.pages()[0] ?? await context.newPage();
  await page.goto('https://www.adscrawl.net');
  console.log(await page.title());
} finally {
  await client.cdp.close(session.sessionId);
}
```

创建接口返回 `sessionId`、`expiresAt` 和 `cdpBaseUrl`。Puppeteer 可通过 `client.cdp.getVersion(session)` 获取 `webSocketDebuggerUrl`。连接 URL 含有 token，避免记录到日志。

## 云浏览器

先创建保存的配置，再调用 start。代理、Cookie、指纹放在 create/update 的 browserSettings 中，启动时传空参数即可。旧 launch 已移除，SDK 会直接提示迁移。

启动结果可同时提供签名 CDP 链接与 Live 地址。CDP 链接为空时检查 cdpErrorCode 并重新获取 endpoint，不要重复启动。Live 需要拥有者登录；可实时查看 Agent 操作，并人工完成登录或验证码。关闭 CDP 或 Live 不会停止实例。

stop 返回 stopping 表示仍在关闭，需查询到 stopped 后才确认释放。配置在停止后保留，delete 只能删除已停止的配置。列表与详情返回摘要，不保证包含 browserSettings。

完整的创建、启动与确认停止示例：[examples/cloud-browser.mjs](./examples/cloud-browser.mjs)。新增筛选参数、CDP endpoint、文件 lease 接口与多格式采集见 [0.2 迁移说明](./MIGRATION.md)。

## 超时与错误

```ts
import AdsCrawl, { AdsCrawlAPIError } from 'adscrawl';

const client = new AdsCrawl();

try {
  const markdown = await client.markdown(
    { url: 'https://www.adscrawl.net', timeoutMs: 60_000 },
    { timeoutMs: 100_000 },
  );
  console.log(markdown);
} catch (error) {
  if (error instanceof AdsCrawlAPIError) {
    console.error(error.status, error.code, error.traceId);
  } else {
    throw error;
  }
}
```

第一组 `timeoutMs` 是服务端任务超时，第二组是 HTTP 总超时，也可传入 `signal` 取消。HTTP 请求默认 160 秒，可被客户端或单次请求设置覆盖。超时、取消不代表远程浏览器已停止。

错误包括 `AdsCrawlAPIError`、`AdsCrawlTimeoutError`、`AdsCrawlConnectionError`、`AdsCrawlResponseError`。API 错误保留状态码、错误代码和脱敏响应体。SDK 不自动重试请求，避免重复计费或重复创建浏览器。云浏览器启动失败如返回 `error.id`，请查询并清理该配置对应的实例。

## 开发与发布

```bash
npm ci
npm run check
npm pack --dry-run
```

更多类型、参数和示例见 [英文 README](./README.md)。首次发布及后续自动发布步骤见 [`RELEASING.md`](./RELEASING.md)。MIT 许可证。
