import { Link } from 'react-router'
import { useMeQuery } from '@/api/endpoints'
import { buttonClass } from '@/components/ui/buttonClass'
import { usePageTitle } from '@/lib/usePageTitle'

const FEATURES = [
  {
    title: 'A timer that behaves like a stackmat',
    body: 'Hold space (or touch and hold on a phone), release to start, any key to stop. Optional WCA inspection with automatic +2 and DNF.',
  },
  {
    title: 'Statistics done right',
    body: 'mo3, ao5, ao12, ao50 and ao100 computed with WCA rules: best and worst trimmed, DNFs counted as worst.',
  },
  {
    title: 'Scrambles for 2x2 to 7x7',
    body: 'Fresh scramble after every solve, in standard notation, without cancelling or redundant moves.',
  },
  {
    title: 'History and progress',
    body: 'Every solve is saved to your account. Fix penalties later, chart your averages and export everything as CSV.',
  },
]

export function LandingPage() {
  usePageTitle('')
  const { data: user } = useMeQuery()

  return (
    <div className="mx-auto max-w-6xl px-4">
      <section className="flex flex-col items-center gap-6 py-16 text-center sm:py-24">
        <p className="rounded-full border border-border px-3 py-1 text-xs text-muted">
          For Rubik&apos;s cube speedsolvers
        </p>
        <h1 className="max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">
          Time your solves. <span className="text-accent">Watch your averages drop.</span>
        </h1>
        <p className="max-w-xl text-base text-muted sm:text-lg">
          CS Timer is a focused speedcubing timer with WCA-correct statistics, scrambles for every
          NxN cube and a synced solve history.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          {user ? (
            <Link to="/timer" className={buttonClass('primary', 'lg')}>
              Open the timer
            </Link>
          ) : (
            <>
              <Link to="/signup" className={buttonClass('primary', 'lg')}>
                Create a free account
              </Link>
              <Link to="/login" className={buttonClass('secondary', 'lg')}>
                Log in
              </Link>
            </>
          )}
        </div>
        <div className="card mt-6 w-full max-w-xl p-8" aria-hidden="true">
          <p className="font-mono text-sm text-muted">
            R U2 F&apos; L D2 B R&apos; U F2 L2 D&apos; R2 B2 U
          </p>
          <p className="tabular mt-4 font-mono text-7xl font-semibold">12.48</p>
          <p className="mt-4 text-sm text-muted">ao5 13.02 · ao12 13.41</p>
        </div>
      </section>

      <section aria-labelledby="features" className="pb-20">
        <h2 id="features" className="sr-only">
          Features
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <li key={f.title} className="card p-6">
              <h3 className="font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm text-muted">{f.body}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
