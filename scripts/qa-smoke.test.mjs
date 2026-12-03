import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkApplication, getCloudFrontUrl } from './qa-smoke.mjs'

test('finds the CloudFront URL in the CDK stack outputs', () => {
  assert.equal(
    getCloudFrontUrl({
      'Apollo-qa-Network': {},
      'Apollo-qa-Compute': { CloudFrontUrl: 'https://qa.example.com' },
    }),
    'https://qa.example.com',
  )
})

test('fails clearly when CDK did not output a CloudFront URL', () => {
  assert.throws(() => getCloudFrontUrl({}), /CloudFrontUrl/)
})

test('checks the web app and API endpoints', async () => {
  const requestedUrls = []
  await checkApplication('https://qa.example.com', async (url) => {
    requestedUrls.push(url.href)
    return new Response('ok', { status: 200 })
  })

  assert.deepEqual(requestedUrls, ['https://qa.example.com/', 'https://qa.example.com/api/'])
})

test('fails the smoke check when an endpoint returns an error', async () => {
  await assert.rejects(
    checkApplication('https://qa.example.com', async (url) => {
      return new Response('unavailable', {
        status: url.pathname === '/api/' ? 503 : 200,
      })
    }),
    /API returned HTTP 503/,
  )
})
