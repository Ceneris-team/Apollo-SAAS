import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const retryIntervalMs = 10_000
const maxAttempts = 30

export function getCloudFrontUrl(outputs) {
  for (const stackOutputs of Object.values(outputs)) {
    if (typeof stackOutputs !== 'object' || stackOutputs === null) continue
    const url = stackOutputs.CloudFrontUrl
    if (typeof url === 'string' && url.length > 0) return url
  }
  throw new Error('CDK outputs do not contain a CloudFrontUrl.')
}

export async function checkApplication(baseUrl, fetcher = fetch) {
  const normalizedBaseUrl = new URL(baseUrl)
  const endpoints = [
    { name: 'Web app', url: new URL('/', normalizedBaseUrl) },
    { name: 'API', url: new URL('/api/', normalizedBaseUrl) },
  ]

  for (const endpoint of endpoints) {
    const response = await fetcher(endpoint.url, {
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) {
      throw new Error(`${endpoint.name} returned HTTP ${response.status}.`)
    }
  }
}

async function verifyWithRetries(baseUrl) {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      await checkApplication(baseUrl)
      console.log(`QA smoke checks passed for ${baseUrl}`)
      return
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      console.error(`Attempt ${attempt}/${maxAttempts} failed: ${message}`)
      if (attempt === maxAttempts) throw error
      await new Promise((resolve) => setTimeout(resolve, retryIntervalMs))
    }
  }
}

async function main() {
  const outputsFile = process.argv[2]
  if (!outputsFile) {
    throw new Error('Usage: node scripts/qa-smoke.mjs <cdk-outputs-file>')
  }
  const outputs = JSON.parse(await readFile(outputsFile, 'utf8'))
  await verifyWithRetries(getCloudFrontUrl(outputs))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
}
