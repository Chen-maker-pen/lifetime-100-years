// Saves the pictures that draw.ts makes into public/ui/items. Needs Playwright and `npm run dev` on the port given.
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)('playwright');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await b.newPage();
page.on('pageerror', (e) => console.error(e.message));
await page.goto(`http://localhost:${process.argv[2] ?? 5173}/tools/farm-pics/index.html`);
await page.waitForFunction(() => window.pics, null, { timeout: 100_000 });
for (const [id, url] of Object.entries(await page.evaluate(() => window.pics))) writeFileSync(new URL(`../../public/ui/items/${id}.webp`, import.meta.url), Buffer.from(url.split(',')[1], 'base64'));
await b.close();
