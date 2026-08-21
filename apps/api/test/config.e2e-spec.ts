import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';

describe('boot configuration', () => {
  let config: ConfigService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    config = moduleRef.get(ConfigService);
  });

  it('serves values that went through the schema, not raw strings', () => {
    expect(config.get('PORT')).toBe(4000);
  });

  it('serves the bucket the media adapter asks for', () => {
    expect(config.getOrThrow('R2_BUCKET_MEDIA')).toBe('artmento-media');
  });
});
