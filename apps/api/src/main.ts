import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { parseApiEnv } from './system/config/api-env.schema';

async function bootstrap() {
  const env = parseApiEnv(process.env);

  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: env.WEB_URL });
  app.setGlobalPrefix('api');
  await app.listen(env.PORT);
}

void bootstrap();
