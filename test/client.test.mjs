import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LinkFetch, LinkFetchError } from '../dist/index.js'

const fake = (status, body, headers = {}) => {
  const calls = []
  return { calls, fetch: async (url, init) => (calls.push({ url: new URL(url), init }), new Response(JSON.stringify(typeof body === 'function' ? body(new URL(url)) : body), { status, headers })) }
}

test('repeats array filters, sends the key and reads credits', async () => {
  const f = fake(200, { total: 0, page: 1, limit: 25, data: [] }, { 'x-credits-remaining': '499' })
  const lf = new LinkFetch({ apiKey: 'lf_test', fetch: f.fetch })
  await lf.jobs.search({ q: 'data engineer', country: ['US', 'DE'], salary: true })
  const { url, init } = f.calls[0]
  assert.equal(url.pathname, '/v1/jobs')
  assert.deepEqual(url.searchParams.getAll('country'), ['US', 'DE'])
  assert.equal(url.searchParams.get('salary'), '1')
  assert.equal(init.headers.authorization, 'Bearer lf_test')
  assert.equal(lf.creditsRemaining, 499)
})

test('salary: false leaves the filter out', async () => {
  const f = fake(200, { data: [] })
  await new LinkFetch({ apiKey: 'lf_test', fetch: f.fetch }).jobs.search({ salary: false })
  assert.equal(f.calls[0].url.searchParams.has('salary'), false)
})

test('iterate stops at the last page and at maxPages', async () => {
  const f = fake(200, (u) => ({ limit: 2, data: u.searchParams.get('page') === '3' ? [5] : [1, 2] }))
  const lf = new LinkFetch({ apiKey: 'lf_test', fetch: f.fetch })
  const all = []; for await (const j of lf.jobs.iterate({ limit: 2 })) all.push(j)
  assert.deepEqual(all, [1, 2, 1, 2, 5])
  const two = []; for await (const j of lf.jobs.iterate({ limit: 2 }, { maxPages: 1 })) two.push(j)
  assert.deepEqual(two, [1, 2])
})

test('API errors carry status and code', async () => {
  const f = fake(402, { error: { code: 'out_of_credits', message: 'No credits left' } })
  await assert.rejects(new LinkFetch({ apiKey: 'lf_test', fetch: f.fetch }).companies.get('stripe'), (e) => e instanceof LinkFetchError && e.status === 402 && e.code === 'out_of_credits')
})
