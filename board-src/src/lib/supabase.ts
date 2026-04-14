import { createClient } from '@supabase/supabase-js'

// URL 优先用环境变量,否则回退到当前 origin(同域部署)
const supabaseUrl =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) ||
  (typeof window !== 'undefined' ? window.location.origin : '')

const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as
  | string
  | undefined

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing Supabase URL or anon key (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)',
  )
}

// 诊断输出(部署后可在浏览器 console 看到)
// eslint-disable-next-line no-console
console.log(
  '[teamc] supabase init | url:',
  supabaseUrl,
  '| key:',
  supabaseAnonKey.slice(0, 40) + '...',
)

// Fetch wrapper:capture supabase-js 的 fetch 调用细节,故障时供诊断
type FetchEntry = {
  time: string
  url: string
  method: string
  hasBody: boolean
  headerKeys: string[]
  status?: number
  error?: string
  errorName?: string
}
export const fetchLog: FetchEntry[] = []

const customFetch: typeof fetch = async (input, init) => {
  const url =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.toString()
        : (input as Request).url
  const entry: FetchEntry = {
    time: new Date().toISOString().slice(11, 23),
    url,
    method: init?.method ?? 'GET',
    hasBody: !!init?.body,
    headerKeys: init?.headers
      ? init.headers instanceof Headers
        ? Array.from(init.headers.keys())
        : Array.isArray(init.headers)
          ? init.headers.map(([k]) => k)
          : Object.keys(init.headers as Record<string, string>)
      : [],
  }
  fetchLog.push(entry)
  if (fetchLog.length > 20) fetchLog.shift()
  try {
    const r = await fetch(input, init)
    entry.status = r.status
    return r
  } catch (e) {
    const err = e as Error
    entry.error = err.message
    entry.errorName = err.name
    throw e
  }
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  global: {
    fetch: customFetch,
  },
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
})
