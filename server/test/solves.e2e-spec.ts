import request from 'supertest';
import {
  ORIGIN,
  TestContext,
  createTestApp,
  resetDatabase,
  sampleSolve,
  signupAgent,
} from './helpers';

type Agent = ReturnType<typeof request.agent>;

describe('Solves (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(ctx.db);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  const create = (agent: Agent, body: object) =>
    agent.post('/api/v1/solves').set('Origin', ORIGIN).send(body);

  async function record(agent: Agent, times: Array<number | [number, string]>, puzzle = '333') {
    for (const t of times) {
      const [timeMs, penalty] = Array.isArray(t) ? t : [t, 'none'];
      await create(agent, sampleSolve({ timeMs, penalty, puzzle })).expect(201);
    }
  }

  describe('authentication', () => {
    it('requires a session for every endpoint', async () => {
      const http = request(ctx.app.getHttpServer());
      await http.get('/api/v1/solves?puzzle=333').expect(401);
      await http.get('/api/v1/solves/stats?puzzle=333').expect(401);
      await http.post('/api/v1/solves').send(sampleSolve()).expect(401);
    });
  });

  describe('create', () => {
    it('records a solve and returns the derived result', async () => {
      const { agent } = await signupAgent(ctx.app);
      const res = await create(agent, sampleSolve({ timeMs: 9_870, penalty: 'plus2' })).expect(201);
      expect(res.body).toMatchObject({
        puzzle: '333',
        timeMs: 9_870,
        penalty: 'plus2',
        resultMs: 11_870,
      });
      expect(res.body).not.toHaveProperty('userId');
      expect(res.body).not.toHaveProperty('user');
    });

    it('is idempotent on clientId', async () => {
      const { agent } = await signupAgent(ctx.app);
      const solve = sampleSolve();
      const first = await create(agent, solve).expect(201);
      const replay = await create(agent, solve).expect(200);
      expect(replay.body.id).toBe(first.body.id);

      const list = await agent.get('/api/v1/solves?puzzle=333').expect(200);
      expect(list.body.total).toBe(1);
    });

    it('rejects a reused clientId with a different payload', async () => {
      const { agent } = await signupAgent(ctx.app);
      const solve = sampleSolve();
      await create(agent, solve).expect(201);
      await create(agent, { ...solve, timeMs: solve.timeMs + 1 }).expect(409);
    });

    it('lets two users use the same clientId independently', async () => {
      const a = await signupAgent(ctx.app);
      const b = await signupAgent(ctx.app);
      const solve = sampleSolve();
      await create(a.agent, solve).expect(201);
      await create(b.agent, solve).expect(201);
    });

    it.each([
      ['unknown puzzle', { puzzle: '999' }],
      ['zero time', { timeMs: 0 }],
      ['fractional time', { timeMs: 10.5 }],
      ['time over 24 h', { timeMs: 86_400_001 }],
      ['bad penalty', { penalty: 'plus4' }],
      ['non-move scramble', { scramble: '<script>alert(1)</script>' }],
      ['non-uuid clientId', { clientId: 'abc' }],
      ['unknown field', { userId: '00000000-0000-4000-8000-000000000000' }],
    ])('rejects %s with 400', async (_label, override) => {
      const { agent } = await signupAgent(ctx.app);
      const res = await create(agent, sampleSolve(override)).expect(400);
      expect(res.body).toMatchObject({ statusCode: 400, error: 'Bad Request' });
    });

    it('accepts big-cube notation', async () => {
      const { agent } = await signupAgent(ctx.app);
      await create(
        agent,
        sampleSolve({ puzzle: '777', scramble: "3Rw2 Uw' F 3Fw D2 Lw R' B2" }),
      ).expect(201);
    });
  });

  describe('list', () => {
    it('pages newest first and filters by puzzle', async () => {
      const { agent } = await signupAgent(ctx.app);
      await record(agent, [10_000, 11_000, 12_000]);
      await record(agent, [5_000], '222');

      const page1 = await agent.get('/api/v1/solves?puzzle=333&limit=2').expect(200);
      expect(page1.body).toMatchObject({ total: 3, page: 1, limit: 2, totalPages: 2 });
      expect(page1.body.items.map((s: { timeMs: number }) => s.timeMs)).toEqual([12_000, 11_000]);

      const page2 = await agent.get('/api/v1/solves?puzzle=333&limit=2&page=2').expect(200);
      expect(page2.body.items.map((s: { timeMs: number }) => s.timeMs)).toEqual([10_000]);
    });

    it('requires a valid puzzle and bounded limit', async () => {
      const { agent } = await signupAgent(ctx.app);
      await agent.get('/api/v1/solves').expect(400);
      await agent.get('/api/v1/solves?puzzle=333&limit=101').expect(400);
    });
  });

  describe('ownership', () => {
    it("hides other users' solves (404, never 403)", async () => {
      const owner = await signupAgent(ctx.app);
      const other = await signupAgent(ctx.app);
      const { body: solve } = await create(owner.agent, sampleSolve()).expect(201);

      await other.agent
        .patch(`/api/v1/solves/${solve.id}`)
        .set('Origin', ORIGIN)
        .send({ penalty: 'dnf' })
        .expect(404);
      await other.agent.delete(`/api/v1/solves/${solve.id}`).set('Origin', ORIGIN).expect(404);
      await other.agent.delete('/api/v1/solves?puzzle=333').set('Origin', ORIGIN).expect(200, {
        deleted: 0,
      });

      const list = await other.agent.get('/api/v1/solves?puzzle=333').expect(200);
      expect(list.body.total).toBe(0);
      const mine = await owner.agent.get('/api/v1/solves?puzzle=333').expect(200);
      expect(mine.body.items[0].penalty).toBe('none');
    });

    it('rejects malformed ids with 400', async () => {
      const { agent } = await signupAgent(ctx.app);
      await agent.delete('/api/v1/solves/123').set('Origin', ORIGIN).expect(400);
    });
  });

  describe('update and delete', () => {
    it('changes the penalty without touching the raw time', async () => {
      const { agent } = await signupAgent(ctx.app);
      const { body: solve } = await create(agent, sampleSolve({ timeMs: 10_000 })).expect(201);

      const plus2 = await agent
        .patch(`/api/v1/solves/${solve.id}`)
        .set('Origin', ORIGIN)
        .send({ penalty: 'plus2' })
        .expect(200);
      expect(plus2.body).toMatchObject({ timeMs: 10_000, resultMs: 12_000 });

      const dnf = await agent
        .patch(`/api/v1/solves/${solve.id}`)
        .set('Origin', ORIGIN)
        .send({ penalty: 'dnf' })
        .expect(200);
      expect(dnf.body).toMatchObject({ timeMs: 10_000, resultMs: null });

      await agent
        .patch(`/api/v1/solves/${solve.id}`)
        .set('Origin', ORIGIN)
        .send({ timeMs: 1 })
        .expect(400);
    });

    it('deletes one solve, then all solves of a puzzle', async () => {
      const { agent } = await signupAgent(ctx.app);
      await record(agent, [10_000, 11_000]);
      await record(agent, [5_000], '222');
      const list = await agent.get('/api/v1/solves?puzzle=333').expect(200);

      await agent
        .delete(`/api/v1/solves/${list.body.items[0].id}`)
        .set('Origin', ORIGIN)
        .expect(204);
      await agent.delete('/api/v1/solves?puzzle=333').set('Origin', ORIGIN).expect(200, {
        deleted: 1,
      });

      const summary = await agent.get('/api/v1/solves/summary').expect(200);
      expect(summary.body.find((p: { puzzle: string }) => p.puzzle === '333').count).toBe(0);
      expect(summary.body.find((p: { puzzle: string }) => p.puzzle === '222').count).toBe(1);
    });
  });

  describe('stats and trend', () => {
    it('applies WCA averaging rules', async () => {
      const { agent } = await signupAgent(ctx.app);
      // Chronological: 12 11 13 DNF 10 -> ao5 drops 10 and the DNF -> mean(11, 12, 13)
      await record(agent, [12_000, 11_000, 13_000, [9_000, 'dnf'], 10_000]);

      const { body } = await agent.get('/api/v1/solves/stats?puzzle=333').expect(200);
      expect(body).toMatchObject({ count: 5, dnfCount: 1, mean: 11_500 });
      expect(body.best.single).toBe(10_000);
      expect(body.current.ao5).toBe(12_000);
      expect(body.current.mo3).toBe('DNF');
      expect(body.best.mo3).toBe(12_000); // only 12, 11, 13 has no DNF
      expect(body.current.ao12).toBeNull();
    });

    it('returns chronological trend points with rolling averages', async () => {
      const { agent } = await signupAgent(ctx.app);
      await record(agent, [10_000, 10_000, 10_000, 10_000, [20_000, 'plus2'], 30_000]);

      const { body } = await agent.get('/api/v1/solves/trend?puzzle=333&limit=10').expect(200);
      expect(body).toHaveLength(6);
      expect(body.map((p: { resultMs: number }) => p.resultMs)).toEqual([
        10_000, 10_000, 10_000, 10_000, 22_000, 30_000,
      ]);
      expect(body[3].ao5).toBeNull();
      expect(body[4].ao5).toBe(10_000);
      expect(body[5].ao5).toBe(14_000); // 10 10 10 22 30 -> mean(10, 10, 22)
    });
  });

  describe('export', () => {
    it('downloads CSV oldest first', async () => {
      const { agent } = await signupAgent(ctx.app);
      await record(agent, [10_000, [12_000, 'plus2'], [9_000, 'dnf']]);

      const res = await agent.get('/api/v1/solves/export?puzzle=333').expect(200);
      expect(res.headers['content-type']).toMatch(/^text\/csv/);
      expect(res.headers['content-disposition']).toMatch(/attachment; filename="cstimer-333-/);
      const lines = res.text.trim().split('\r\n');
      expect(lines[0]).toBe('no,puzzle,result_seconds,raw_seconds,penalty,scramble,solved_at');
      expect(lines).toHaveLength(4);
      expect(lines[1]).toMatch(/^1,333,10\.000,10\.000,none,/);
      expect(lines[2]).toMatch(/^2,333,14\.000,12\.000,plus2,/);
      expect(lines[3]).toMatch(/^3,333,DNF,9\.000,dnf,/);
    });
  });

  describe('account deletion', () => {
    it('cascades to solves', async () => {
      const { agent, user } = await signupAgent(ctx.app);
      await record(agent, [10_000]);
      await agent
        .delete('/api/v1/users/me')
        .set('Origin', ORIGIN)
        .send({ password: 'Valid-password-1' })
        .expect(204);
      const [{ count }] = await ctx.db.query(
        'SELECT count(*)::int AS count FROM solves WHERE user_id = $1',
        [user.id],
      );
      expect(count).toBe(0);
    });
  });
});
