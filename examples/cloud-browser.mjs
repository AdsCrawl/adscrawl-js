import { setTimeout as delay } from 'node:timers/promises';
import AdsCrawl from '../dist/esm/index.js';

const client = new AdsCrawl();
const { id } = await client.cloudBrowsers.create({
  remark: 'Agent workflow', browserSettings: { countryCode: 'GLOBAL' },
});
try {
  const { runtime, cdpErrorCode } = await client.cloudBrowsers.start(id);
  console.log({ id, status: runtime.status, cdpAvailable: Boolean(runtime.cdpBaseUrl), cdpErrorCode });
  // Pass runtime.cdpBaseUrl to your CDP client when available.
  // Open runtime.connectUrl privately as the profile owner for login or manual control.
  // If CDP is unavailable, retry cdpEndpoint(id, runtime.sessionId), not start().
} finally {
  const end = Date.now() + 120_000;
  let result = await client.cloudBrowsers.stop(id, { timeoutMs: 10_000 });
  while (result.runtime.status !== 'stopped' && Date.now() < end) {
    await delay(1000);
    result = await client.cloudBrowsers.get(id, { timeoutMs: 10_000 });
  }
  if (result.runtime.status !== 'stopped') throw new Error(`Stop unconfirmed for ${id}; inspect the profile and retry stop.`);
}
