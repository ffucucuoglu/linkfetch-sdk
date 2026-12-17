export type Seniority = 'internship' | 'entry' | 'associate' | 'mid_senior' | 'director' | 'executive' | 'not_applicable'
export type Employment = 'full_time' | 'part_time' | 'contract' | 'temporary' | 'internship' | 'volunteer' | 'other'

export interface Job {
  id: number
  url: string
  title: string
  company: { id: number | null; name: string | null; logo_url: string | null }
  location: string | null
  country_code: string | null
  posted_at: string | null
  seniority: string | null
  employment_type: string | null
  salary: { min: number | null; max: number | null; currency: string | null; period: string | null } | null
  applicant_count: number | null
}

export interface Company {
  id: number
  name: string
  slug: string
  linkedin_url: string
  logo_url: string | null
  industry: string | null
  size: { min: number | null; max: number | null }
  linkedin_members: number | null
  headquarters: { city: string | null; country_code: string | null }
  website: string | null
  jobs_last_30_days: number
  last_job_seen_at: string | null
}

export interface Page<T> {
  total: number
  /** True when `total` stopped counting at a cap. */
  total_capped: boolean
  page: number
  limit: number
  data: T[]
}

export interface JobSearch {
  /** Keywords in the job title. */
  q?: string
  company?: string
  /** ISO 3166-1 alpha-2, such as "US" or ["US", "DE"]. */
  country?: string | string[]
  seniority?: Seniority | Seniority[]
  employment?: Employment | Employment[]
  posted?: '24h' | '3d' | '7d' | '30d'
  /** Only jobs that list a salary. */
  salary?: boolean
  /** 1 to 50. Default 25. */
  limit?: number
  page?: number
}

export interface CompanySearch {
  q?: string
  industry?: string
  /** Headquarters country, ISO 3166-1 alpha-2. */
  country?: string | string[]
  /** Minimum number of employees. */
  size?: number
  /** Only companies that posted jobs in the last 30 days. */
  hiring?: boolean
  limit?: number
  page?: number
}

export interface RecordRef {
  type: 'job' | 'company'
  id: number
}

export interface LinkFetchOptions {
  /** Your `lf_…` key. Defaults to the LINKFETCH_API_KEY environment variable. */
  apiKey?: string
  baseUrl?: string
  fetch?: typeof fetch
}

export class LinkFetchError extends Error {
  constructor(
    message: string,
    /** HTTP status, such as 401 (bad key) or 402 (out of credits). */
    readonly status: number,
    readonly code: string,
  ) {
    super(message)
    this.name = 'LinkFetchError'
  }
}

type Query = Record<string, string | number | boolean | string[] | undefined>

export class LinkFetch {
  /** Credits left after the last charged request, or null before the first one. */
  creditsRemaining: number | null = null

  readonly #key: string
  readonly #base: string
  readonly #fetch: typeof fetch

  constructor(options: LinkFetchOptions = {}) {
    const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
    const key = options.apiKey ?? env?.LINKFETCH_API_KEY
    if (!key) throw new Error('LinkFetch: pass { apiKey } or set LINKFETCH_API_KEY. Create a key at https://linkfetch.io/app')
    this.#key = key
    this.#base = (options.baseUrl ?? 'https://linkfetch.io').replace(/\/+$/, '')
    this.#fetch = options.fetch ?? globalThis.fetch.bind(globalThis)
  }

  readonly jobs = {
    /** Search LinkedIn jobs. 1 credit per page, however many rows come back. */
    search: (query: JobSearch = {}) => this.request<Page<Job>>('GET', '/v1/jobs', { query: { ...query, salary: query.salary ? '1' : undefined } }),
    /** One job with its full description. 1 credit. */
    get: (id: number | string) => this.request<Record<string, unknown>>('GET', `/v1/jobs/${encodeURIComponent(id)}`),
    /** Every matching job, page by page. Each page costs 1 credit, so set `maxPages`. */
    iterate: (query: JobSearch = {}, options: { maxPages?: number } = {}) => this.#iterate((page) => this.jobs.search({ limit: 50, ...query, page }), query.page, options.maxPages),
  }

  readonly companies = {
    /** Search companies. 1 credit per page. */
    search: (query: CompanySearch = {}) => this.request<Page<Company>>('GET', '/v1/companies', { query: { ...query, hiring: query.hiring ? '1' : undefined } }),
    /** One company's profile and newest jobs, by numeric id or linkedin.com/company slug. 1 credit. */
    get: (idOrSlug: number | string) => this.request<Record<string, unknown>>('GET', `/v1/companies/${encodeURIComponent(idOrSlug)}`),
    iterate: (query: CompanySearch = {}, options: { maxPages?: number } = {}) => this.#iterate((page) => this.companies.search({ limit: 50, ...query, page }), query.page, options.maxPages),
  }

  /** AI functions over up to 25 jobs or companies per call. */
  readonly ai = {
    score: (records: RecordRef[], criteria: string) => this.request<Record<string, unknown>>('POST', '/v1/ai/score', { body: { records, criteria } }),
    classify: (records: RecordRef[], categories: string[], instructions?: string) => this.request<Record<string, unknown>>('POST', '/v1/ai/classify', { body: { records, categories, instructions } }),
    extract: (records: RecordRef[], fields: { name: string; description: string }[]) => this.request<Record<string, unknown>>('POST', '/v1/ai/extract', { body: { records, fields } }),
  }

  /** Call any endpoint in https://linkfetch.io/openapi.json. */
  async request<T>(method: string, path: string, options: { query?: Query; body?: unknown } = {}): Promise<T> {
    const url = new URL(this.#base + path)
    for (const [name, value] of Object.entries(options.query ?? {})) {
      for (const v of Array.isArray(value) ? value : [value]) if (v !== undefined) url.searchParams.append(name, String(v))
    }
    const res = await this.#fetch(url, {
      method,
      headers: { authorization: `Bearer ${this.#key}`, accept: 'application/json', ...(options.body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    })
    const credits = res.headers.get('x-credits-remaining')
    if (credits !== null) this.creditsRemaining = Number(credits)
    const json = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null
    if (!res.ok) throw new LinkFetchError(json?.error?.message ?? `HTTP ${res.status}`, res.status, json?.error?.code ?? 'http_error')
    return json as T
  }

  async *#iterate<T>(load: (page: number) => Promise<Page<T>>, first = 1, maxPages = Infinity): AsyncGenerator<T> {
    for (let i = 0; i < maxPages; i++) {
      const page = await load(first + i)
      yield* page.data
      if (page.data.length < page.limit) return
    }
  }
}
