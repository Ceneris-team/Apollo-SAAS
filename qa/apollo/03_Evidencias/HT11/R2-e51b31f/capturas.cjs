const { resolve, join } = require('node:path')
const { pathToFileURL } = require('node:url')
const { existsSync } = require('node:fs')
const [dir, packages] = process.argv.slice(2)
const { chromium } = require(join(packages, 'playwright'))

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: 1140, height: 580 } })
    for (const [file, last] of [
      ['docker-build-runtime.txt', true], ['prisma-migrate.txt', true],
      ['worker-arranque.txt', false], ['medicion-ppt50.txt', false],
    ]) {
      if (!existsSync(join(dir, file))) continue
      await page.goto(pathToFileURL(resolve(dir, file)).href)
      if (last) await page.evaluate(() => window.scrollTo(0, document.scrollingElement.scrollHeight))
      await page.screenshot({ path: join(dir, 'visor-' + file.replace('.txt', '.png')), clip: file === 'medicion-ppt50.txt' ? { x: 0, y: 0, width: 1140, height: 160 } : undefined })
    }
  } finally {
    await browser.close()
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1 })

