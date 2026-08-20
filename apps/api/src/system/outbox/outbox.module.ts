import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { OutboxPublisher } from './outbox-publisher.worker';

@Module({
  imports: [ScheduleModule.forRoot()],
  providers: [OutboxPublisher],
  exports: [OutboxPublisher],
})
export class OutboxModule {}
