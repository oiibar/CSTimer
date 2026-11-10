import 'reflect-metadata';
import * as argon2 from 'argon2';
import { randomUUID } from 'crypto';
import { Penalty, Solve } from '../solves/entities/solve.entity';
import { Puzzle } from '../solves/puzzles';
import { User } from '../users/entities/user.entity';
import { AppDataSource } from './data-source';

/**
 * Development seed. Idempotent: users are upserted and solves are only
 * generated for a user/puzzle that has none. All data is fictional.
 *
 *   demo@cstimer.dev / Demo-password-1   (several hundred solves)
 *   alex@cstimer.dev / Demo-password-1   (a few 3x3 solves)
 */
const PASSWORD = 'Demo-password-1';
const DAY = 86_400_000;

/** Small seeded PRNG (mulberry32) so every seed run produces the same data. */
function prng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Minimal scramble generator for seed data only (the client owns real generation). */
function scramble(rand: () => number, puzzle: Puzzle): string {
  const size = Number(puzzle[0]);
  const faces = size === 2 ? ['U', 'R', 'F'] : ['U', 'D', 'L', 'R', 'F', 'B'];
  const length = { 2: 11, 3: 20, 4: 40, 5: 60, 6: 80, 7: 100 }[size] as number;
  const moves: string[] = [];
  let last = '';
  while (moves.length < length) {
    const face = faces[Math.floor(rand() * faces.length)];
    if (face === last) continue;
    last = face;
    const wide = size >= 4 && rand() < 0.4 ? 'w' : '';
    const layers = wide && size >= 6 && rand() < 0.5 ? '3' : '';
    moves.push(`${layers}${face}${wide}${['', "'", '2'][Math.floor(rand() * 3)]}`);
  }
  return moves.join(' ');
}

interface Plan {
  puzzle: Puzzle;
  count: number;
  /** Mean time at the start and the end of the period, in seconds. */
  from: number;
  to: number;
  days: number;
}

function generate(userId: string, plan: Plan, rand: () => number): Partial<Solve>[] {
  const now = Date.now();
  return Array.from({ length: plan.count }, (_, i) => {
    const progress = i / Math.max(1, plan.count - 1);
    const mean = plan.from + (plan.to - plan.from) * progress;
    // Roughly normal noise (sum of uniforms), right-skewed like real solves.
    const noise = (rand() + rand() + rand() - 1.5) * mean * 0.18 + rand() * rand() * mean * 0.25;
    const roll = rand();
    return {
      userId,
      clientId: randomUUID(),
      puzzle: plan.puzzle,
      timeMs: Math.max(800, Math.round((mean + noise) * 1000)),
      penalty: roll < 0.025 ? Penalty.Dnf : roll < 0.07 ? Penalty.PlusTwo : Penalty.None,
      scramble: scramble(rand, plan.puzzle),
      createdAt: new Date(now - plan.days * DAY * (1 - progress) - (plan.count - i) * 1000),
    };
  });
}

async function upsertUser(email: string, username: string): Promise<User> {
  const repo = AppDataSource.getRepository(User);
  const existing = await repo.findOne({ where: { email } });
  if (existing) return existing;
  return repo.save(
    repo.create({
      email,
      username,
      passwordHash: await argon2.hash(PASSWORD, {
        type: argon2.argon2id,
        memoryCost: 19_456,
        timeCost: 2,
        parallelism: 1,
      }),
      emailVerifiedAt: new Date(),
    }),
  );
}

async function main() {
  await AppDataSource.initialize();
  try {
    const demo = await upsertUser('demo@cstimer.dev', 'demo');
    const alex = await upsertUser('alex@cstimer.dev', 'alex');

    const plans: Array<[User, Plan]> = [
      [demo, { puzzle: '333', count: 420, from: 24, to: 15.5, days: 60 }],
      [demo, { puzzle: '222', count: 150, from: 8, to: 5, days: 45 }],
      [demo, { puzzle: '444', count: 60, from: 85, to: 68, days: 30 }],
      [alex, { puzzle: '333', count: 25, from: 40, to: 35, days: 7 }],
    ];

    const repo = AppDataSource.getRepository(Solve);
    const rand = prng(42);
    let created = 0;
    for (const [user, plan] of plans) {
      if (await repo.exist({ where: { userId: user.id, puzzle: plan.puzzle } })) continue;
      const rows = generate(user.id, plan, rand);
      await repo.insert(rows.map((r) => ({ ...r, updatedAt: r.createdAt })));
      created += rows.length;
    }

    console.log(`Seed complete: 2 demo users, ${created} new solves.`);
    console.log(`Log in with demo@cstimer.dev / ${PASSWORD}`);
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
