import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { Readable } from 'stream';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  CreateSolveDto,
  ListSolvesQueryDto,
  PuzzleQueryDto,
  TrendQueryDto,
  UpdateSolveDto,
} from './dto/solve.dto';
import { SolvesService } from './solves.service';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Thin HTTP layer: validation in DTOs, rules and ownership in the service. */
@ApiTags('solves')
@UseGuards(JwtAuthGuard)
@Controller({ path: 'solves', version: '1' })
export class SolvesController {
  constructor(private readonly solves: SolvesService) {}

  @Get()
  @ApiOperation({ summary: "List the current user's solves for a puzzle, newest first" })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListSolvesQueryDto) {
    return this.solves.list(user.id, query);
  }

  @Post()
  @ApiOperation({ summary: 'Record a solve (idempotent on clientId)' })
  @ApiResponse({ status: 201, description: 'Created' })
  @ApiResponse({ status: 200, description: 'Already recorded with this clientId' })
  @ApiResponse({ status: 409, description: 'clientId reused for a different solve' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSolveDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { solve, created } = await this.solves.create(user.id, dto);
    res.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return solve;
  }

  @Get('summary')
  @ApiOperation({ summary: 'Number of solves per puzzle' })
  summary(@CurrentUser() user: AuthenticatedUser) {
    return this.solves.summary(user.id);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Current and best single, mo3, ao5, ao12, ao50, ao100 (WCA rules)' })
  stats(@CurrentUser() user: AuthenticatedUser, @Query() query: PuzzleQueryDto) {
    return this.solves.stats(user.id, query.puzzle);
  }

  @Get('trend')
  @ApiOperation({ summary: 'Recent results with rolling ao5/ao12, oldest first (for charts)' })
  trend(@CurrentUser() user: AuthenticatedUser, @Query() query: TrendQueryDto) {
    return this.solves.trend(user.id, query);
  }

  @Get('export')
  @ApiOperation({ summary: 'Download all solves of a puzzle as CSV' })
  @ApiProduces('text/csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  exportCsv(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PuzzleQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const date = new Date().toISOString().slice(0, 10);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="cstimer-${query.puzzle}-${date}.csv"`,
    );
    return new StreamableFile(Readable.from(this.solves.exportCsv(user.id, query.puzzle)));
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Change the penalty of a solve' })
  @ApiResponse({ status: 404, description: 'Not found (or not yours)' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', uuid) id: string,
    @Body() dto: UpdateSolveDto,
  ) {
    return this.solves.update(user.id, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a solve' })
  @ApiResponse({ status: 404, description: 'Not found (or not yours)' })
  async remove(@CurrentUser() user: AuthenticatedUser, @Param('id', uuid) id: string) {
    await this.solves.remove(user.id, id);
  }

  @Delete()
  @ApiOperation({ summary: 'Delete every solve of one puzzle' })
  removeAll(@CurrentUser() user: AuthenticatedUser, @Query() query: PuzzleQueryDto) {
    return this.solves.removeAll(user.id, query.puzzle);
  }
}
