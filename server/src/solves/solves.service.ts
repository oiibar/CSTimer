import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Paginated } from '../common/dto/pagination.dto';
import { CSV_HEADER, toCsvRow } from './csv';
import { CreateSolveDto, ListSolvesQueryDto, TrendQueryDto, UpdateSolveDto } from './dto/solve.dto';
import { SolveResponse, toSolveResponse } from './dto/solve-response';
import { Solve } from './entities/solve.entity';
import { PUZZLES, Puzzle } from './puzzles';
import { DNF, PuzzleStats, StatValue, computeStats, effectiveResult, rolling } from './stats';

export interface CreateSolveResult {
  solve: SolveResponse;
  /** false when the clientId was already used (idempotent replay). */
  created: boolean;
}

export interface TrendPoint {
  id: string;
  createdAt: string;
  resultMs: number | null;
  ao5: StatValue;
  ao12: StatValue;
}

export interface PuzzleSummary {
  puzzle: Puzzle;
  count: number;
}

const EXPORT_BATCH = 1000;

/**
 * Every method takes the owner's id and scopes its query by it, so a solve
 * of another user is indistinguishable from one that does not exist (404).
 */
@Injectable()
export class SolvesService {
  constructor(@InjectRepository(Solve) private readonly solves: Repository<Solve>) {}

  async create(userId: string, dto: CreateSolveDto): Promise<CreateSolveResult> {
    const inserted = await this.solves
      .createQueryBuilder()
      .insert()
      .into(Solve)
      .values({
        userId,
        clientId: dto.clientId,
        puzzle: dto.puzzle,
        timeMs: dto.timeMs,
        penalty: dto.penalty,
        scramble: dto.scramble,
      })
      .orIgnore() // ON CONFLICT DO NOTHING on (user_id, client_id)
      .returning('id')
      .execute();

    const created = inserted.raw.length > 0;
    const solve = await this.solves.findOneOrFail({
      where: { userId, clientId: dto.clientId },
    });

    // Same idempotency key with a different payload is a client bug, not a retry.
    if (
      !created &&
      (solve.puzzle !== dto.puzzle ||
        solve.timeMs !== dto.timeMs ||
        solve.scramble !== dto.scramble)
    ) {
      throw new ConflictException('clientId was already used for a different solve');
    }
    return { solve: toSolveResponse(solve), created };
  }

  async list(userId: string, query: ListSolvesQueryDto): Promise<Paginated<SolveResponse>> {
    const [rows, total] = await this.solves.findAndCount({
      where: { userId, puzzle: query.puzzle },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    });
    return {
      items: rows.map(toSolveResponse),
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    };
  }

  async update(userId: string, id: string, dto: UpdateSolveDto): Promise<SolveResponse> {
    const solve = await this.getOwned(userId, id);
    solve.penalty = dto.penalty;
    return toSolveResponse(await this.solves.save(solve));
  }

  async remove(userId: string, id: string): Promise<void> {
    const { affected } = await this.solves.delete({ id, userId });
    if (!affected) throw new NotFoundException('Solve not found');
  }

  async removeAll(userId: string, puzzle: Puzzle): Promise<{ deleted: number }> {
    const { affected } = await this.solves.delete({ userId, puzzle });
    return { deleted: affected ?? 0 };
  }

  async summary(userId: string): Promise<PuzzleSummary[]> {
    const rows: Array<{ puzzle: Puzzle; count: string }> = await this.solves
      .createQueryBuilder('s')
      .select('s.puzzle', 'puzzle')
      .addSelect('COUNT(*)', 'count')
      .where('s.user_id = :userId', { userId })
      .groupBy('s.puzzle')
      .getRawMany();
    const counts = new Map(rows.map((r) => [r.puzzle, Number(r.count)]));
    return PUZZLES.map((puzzle) => ({ puzzle, count: counts.get(puzzle) ?? 0 }));
  }

  async stats(userId: string, puzzle: Puzzle): Promise<PuzzleStats> {
    return computeStats(await this.chronological(userId, puzzle));
  }

  /**
   * The last `limit` solves in chronological order with the rolling ao5 and
   * ao12 that ended on each of them (computed over the full history, so the
   * first points of the window are not artificially empty).
   */
  async trend(userId: string, query: TrendQueryDto): Promise<TrendPoint[]> {
    const solves = await this.chronological(userId, query.puzzle, true);
    const results = solves.map(effectiveResult);
    const ao5 = rolling(results, 5);
    const ao12 = rolling(results, 12);
    const start = Math.max(0, solves.length - query.limit);
    return solves.slice(start).map((s, i) => {
      const r = results[start + i];
      return {
        id: s.id,
        createdAt: s.createdAt.toISOString(),
        resultMs: r === DNF ? null : r,
        ao5: ao5[start + i],
        ao12: ao12[start + i],
      };
    });
  }

  /** Streams CSV in batches so memory stays flat regardless of history size. */
  async *exportCsv(userId: string, puzzle: Puzzle): AsyncGenerator<string> {
    yield CSV_HEADER.join(',') + '\r\n';
    for (let offset = 0; ; offset += EXPORT_BATCH) {
      const batch = await this.solves.find({
        where: { userId, puzzle },
        order: { createdAt: 'ASC', id: 'ASC' },
        skip: offset,
        take: EXPORT_BATCH,
      });
      if (!batch.length) return;
      yield batch.map((s, i) => toCsvRow(s, offset + i + 1)).join('\r\n') + '\r\n';
      if (batch.length < EXPORT_BATCH) return;
    }
  }

  private async getOwned(userId: string, id: string): Promise<Solve> {
    const solve = await this.solves.findOne({ where: { id, userId } });
    if (!solve) throw new NotFoundException('Solve not found');
    return solve;
  }

  /** Only the columns statistics need, oldest first. */
  private chronological(userId: string, puzzle: Puzzle, withMeta = false): Promise<Solve[]> {
    return this.solves.find({
      select: withMeta
        ? { id: true, timeMs: true, penalty: true, createdAt: true }
        : { timeMs: true, penalty: true },
      where: { userId, puzzle },
      order: { createdAt: 'ASC', id: 'ASC' },
    });
  }
}
