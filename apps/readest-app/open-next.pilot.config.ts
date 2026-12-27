import { defineCloudflareConfig } from '@opennextjs/cloudflare';
import staticAssetsIncrementalCache from '@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache';

// No upstream R2/KV bindings, cron, or hosted voice services.
// Every page is prerendered and none is revalidated, so pages are answered from the files deployed
// with the Worker, before the Next.js server has to start. The deploy workflow copies them there
// (`populateCache`); without that step each page is rendered anew on every visit.
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
  enableCacheInterception: true,
});
