// Optional screenshot regression (#14). Requires: npm i -D playwright && npx playwright install chromium
// Usage: node scripts/screenshot.mjs [url]
import { chromium } from 'playwright';
const url = process.argv[2] || 'https://spidychoipro.github.io/chess-variants-lab/';
const viewports = [[1920,1080],[1366,768],[390,844],[360,740]];
const browser = await chromium.launch();
for (const [w,h] of viewports) {
  const page = await browser.newPage({ viewport:{width:w,height:h} });
  await page.goto(url, { waitUntil:'networkidle' });
  const box = await page.locator('#board').boundingBox();
  if (!box || Math.abs(box.width-box.height) > 2) throw new Error(`board not square at ${w}x${h}: ${JSON.stringify(box)}`);
  await page.screenshot({ path:`screenshot-${w}x${h}.png` });
  console.log(w,h,'board',Math.round(box.width),'square OK');
  await page.close();
}
await browser.close();
