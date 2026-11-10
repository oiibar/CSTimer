import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Solve } from './entities/solve.entity';
import { SolvesController } from './solves.controller';
import { SolvesService } from './solves.service';

@Module({
  imports: [TypeOrmModule.forFeature([Solve]), AuthModule],
  controllers: [SolvesController],
  providers: [SolvesService],
})
export class SolvesModule {}
