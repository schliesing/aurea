import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const page = await browser.newContext().then(c => c.newPage());
await page.goto('file:///tmp/manual/manual.html', { waitUntil: 'networkidle', timeout: 60000 });
await page.pdf({
  path: '/root/scanner-clinico/docs/Manual-Aurea.pdf',
  format: 'A4',
  printBackground: true,
  margin: { top: '20mm', bottom: '18mm', left: '16mm', right: '16mm' },
});
await browser.close();
console.log('PDF gerado');
