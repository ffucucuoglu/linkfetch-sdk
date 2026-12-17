# linkfetch-sdk

TypeScript client for the [LinkFetch](https://linkfetch.io/data?utm_source=npm&utm_medium=package&utm_campaign=linkfetch-sdk) API. Search LinkedIn jobs and companies from Node.js, Bun, Deno or any runtime with `fetch`. No LinkedIn account, no browser, no dependencies.

```bash
npm install linkfetch-sdk
```

```ts
import { LinkFetch } from 'linkfetch-sdk'

const linkfetch = new LinkFetch({ apiKey: process.env.LINKFETCH_API_KEY })

const jobs = await linkfetch.jobs.search({
  q: 'data engineer',
  country: ['US', 'DE'],
  posted: '7d',
  salary: true,
})

for (const job of jobs.data) console.log(job.title, job.company.name, job.salary)
console.log(linkfetch.creditsRemaining)
```

[Create a free API key](https://linkfetch.io/signup?utm_source=npm&utm_medium=package&utm_campaign=linkfetch-sdk): 500 credits, no card. A search costs 1 credit whether it returns one row or fifty.

## Methods

| Method | What it does | Credits |
|---|---|---|
| `jobs.search(query)` | Jobs by title, company, country, seniority, employment type, posted date, salary listed | 1 per page |
| `jobs.get(id)` | One job with its full description | 1 |
| `jobs.iterate(query, { maxPages })` | Async iterator over every match | 1 per page |
| `companies.search(query)` | Companies by name, industry, HQ country, size, hiring now | 1 per page |
| `companies.get(idOrSlug)` | One company and its newest jobs | 1 |
| `companies.iterate(query, { maxPages })` | Async iterator over every match | 1 per page |
| `ai.score(records, criteria)` | Score up to 25 jobs or companies from 0 to 100 | 1 |
| `ai.classify(records, categories)` | Sort them into your categories | 1 |
| `ai.extract(records, fields)` | Pull out fields you name, such as tech stack | 1 |
| `request(method, path, options)` | Any other endpoint in the [OpenAPI spec](https://linkfetch.io/openapi.json) | varies |

## Find companies hiring for a technology

```ts
const found = await linkfetch.jobs.search({ q: 'Snowflake', posted: '30d', limit: 25 })
const stacks = await linkfetch.ai.extract(
  found.data.map((job) => ({ type: 'job', id: job.id })),
  [{ name: 'tech_stack', description: 'Databases, languages and cloud tools the job asks for' }],
)
```

## Errors

Failed requests throw `LinkFetchError` with `status` and `code`. 401 means a bad key and 402 means you are out of credits.

## Related

- [linkfetch-mcp](https://www.npmjs.com/package/linkfetch-mcp): the same data as tools for Claude, Cursor and other AI agents
- [Free LinkedIn jobs sample](https://github.com/ffucucuoglu/linkedin-jobs-dataset): 10,000 postings and statistics for 41 countries

MIT licence. Not affiliated with LinkedIn.
