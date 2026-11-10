// k6 load test: what a logged-in cuber's browser does during a session.
// Every solve triggers one write (POST /solves) followed by refetches of the
// statistics, summary and recent list; the progress page reads the trend.
//
//   docker run --rm -i --network cstimer_default -e BASE_URL=http://api:4000 \
//     grafana/k6:1.3.0 run - < tests/load/session.js
//
// Rate limiting is per client IP; a single load generator must run against an
// API started with a raised THROTTLE_LIMIT (see docs/performance.md).
// Reads use the seeded demo account (420 3x3 solves). Writes go to the seeded
// alex account's 5x5 list, which teardown() deletes again.
import http from 'k6/http'
import { check, group, sleep } from 'k6'
import { randomString, uuidv4 } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js'

const BASE = `${__ENV.BASE_URL || 'http://localhost:4100'}/api/v1`
const JSON_HEADERS = { 'Content-Type': 'application/json' }

export const options = {
  scenarios: {
    session: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '15s', target: 25 },
        { duration: '45s', target: 50 },
        { duration: '10s', target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{name:stats}': ['p(95)<300'],
    'http_req_duration{name:summary}': ['p(95)<300'],
    'http_req_duration{name:recent}': ['p(95)<300'],
    'http_req_duration{name:trend}': ['p(95)<300'],
    'http_req_duration{name:create}': ['p(95)<300'],
  },
}

function login(email) {
  const res = http.post(
    `${BASE}/auth/login`,
    JSON.stringify({ email, password: 'Demo-password-1' }),
    { headers: JSON_HEADERS },
  )
  check(res, { 'login ok': (r) => r.status === 200 })
  return res.cookies.cst_access[0].value
}

export function setup() {
  return { reader: login('demo@cstimer.dev'), writer: login('alex@cstimer.dev') }
}

const auth = (token) => ({ Authorization: `Bearer ${token}` })

export default function (data) {
  group('read session', () => {
    const h = { headers: auth(data.reader) }
    const stats = http.get(`${BASE}/solves/stats?puzzle=333`, { ...h, tags: { name: 'stats' } })
    check(stats, { 'stats 200': (r) => r.status === 200 })
    const summary = http.get(`${BASE}/solves/summary`, { ...h, tags: { name: 'summary' } })
    check(summary, { 'summary 200': (r) => r.status === 200 })
    const recent = http.get(`${BASE}/solves?puzzle=333&limit=12`, { ...h, tags: { name: 'recent' } })
    check(recent, { 'recent 200': (r) => r.status === 200 })
    if (Math.random() < 0.2) {
      const trend = http.get(`${BASE}/solves/trend?puzzle=333&limit=200`, {
        ...h,
        tags: { name: 'trend' },
      })
      check(trend, { 'trend 200': (r) => r.status === 200 })
    }
  })

  group('record a solve', () => {
    const body = {
      clientId: uuidv4(),
      puzzle: '555',
      timeMs: 60_000 + Math.floor(Math.random() * 30_000),
      penalty: 'none',
      scramble: `Rw U2 ${randomString(1, 'RUFDLB')}`,
    }
    const res = http.post(`${BASE}/solves`, JSON.stringify(body), {
      headers: { ...JSON_HEADERS, ...auth(data.writer) },
      tags: { name: 'create' },
    })
    check(res, { 'create 201': (r) => r.status === 201 })
  })

  sleep(1)
}

export function teardown(data) {
  const res = http.del(`${BASE}/solves?puzzle=555`, null, { headers: auth(data.writer) })
  check(res, { 'cleanup ok': (r) => r.status === 200 || r.status === 204 })
}
