import { ConfigService } from '@nestjs/config';
import appDataSource from '../src/database/data-source';
import { OutboxPublisher } from '../src/system/outbox/outbox-publisher.worker';

describe('OutboxPublisher', () => {
  let publisher: OutboxPublisher;
  let calls: { url: string; init: RequestInit }[];
  let respond: () => Response;

  const config = new ConfigService({
    WEB_URL: 'http://web.test',
    REVALIDATE_SECRET: 'r'.repeat(32),
  });

  const query = async <T = unknown>(
    sql: string,
    params: unknown[] = [],
  ): Promise<T[]> => await appDataSource.query(sql, params);

  const addEvent = async (
    payload: Record<string, unknown>,
    eventId?: string,
  ) => {
    const [row] = await query<{ id: string; event_id: string }>(
      `INSERT INTO system.outbox (event_id, name, payload)
       VALUES (COALESCE($1, gen_random_uuid()), 'content.published', $2)
       RETURNING id, event_id`,
      [eventId ?? null, JSON.stringify(payload)],
    );

    return row;
  };

  const rowById = async (id: string) => {
    const [row] = await query<{
      attempts: number;
      sent_at: string | null;
      last_error: string | null;
      next_attempt_at: string;
    }>(
      'SELECT attempts, sent_at, last_error, next_attempt_at FROM system.outbox WHERE id = $1',
      [id],
    );

    return row;
  };

  const realFetch = global.fetch;

  beforeAll(async () => {
    await appDataSource.initialize();
  });

  beforeEach(async () => {
    await query('TRUNCATE system.outbox');
    calls = [];
    respond = () => new Response('{}', { status: 200 });
    global.fetch = ((url: string, init: RequestInit) => {
      calls.push({ url, init });

      return Promise.resolve(respond());
    }) as unknown as typeof fetch;
    publisher = new OutboxPublisher(appDataSource, config);
  });

  afterEach(() => {
    global.fetch = realFetch;
  });

  afterAll(async () => {
    await query('TRUNCATE system.outbox');
    await appDataSource.destroy();
  });

  it('posts a published event to the web revalidation route with the shared secret', async () => {
    const row = await addEvent({
      productId: 'p1',
      slug: 'diamond-ring',
      skus: ['AM-1', 'AM-2'],
    });

    await publisher.drain();

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('http://web.test/api/revalidate');
    expect(
      (calls[0].init.headers as Record<string, string>).authorization,
    ).toBe(`Bearer ${'r'.repeat(32)}`);
    expect(JSON.parse(calls[0].init.body as string)).toEqual({
      slug: 'diamond-ring',
      skus: ['AM-1', 'AM-2'],
    });
    expect((await rowById(row.id)).sent_at).not.toBeNull();
  });

  it('never sends the same row twice', async () => {
    await addEvent({ productId: 'p1', slug: 'ring-one', skus: [] });

    await publisher.drain();
    await publisher.drain();

    expect(calls).toHaveLength(1);
  });

  it('leaves a row unsent and records the failure when the web app answers 500', async () => {
    const row = await addEvent({ productId: 'p1', slug: 'ring-two', skus: [] });
    respond = () => new Response('boom', { status: 500 });

    await publisher.drain();
    const after = await rowById(row.id);

    expect(after.sent_at).toBeNull();
    expect(after.attempts).toBe(1);
    expect(after.last_error).toContain('500');
  });

  it('backs off further with every attempt', async () => {
    const row = await addEvent({
      productId: 'p1',
      slug: 'ring-three',
      skus: [],
    });
    respond = () => new Response('boom', { status: 500 });

    await publisher.drain();
    const first = await rowById(row.id);
    await query(
      'UPDATE system.outbox SET next_attempt_at = now() WHERE id = $1',
      [row.id],
    );
    await publisher.drain();
    const second = await rowById(row.id);

    expect(second.attempts).toBe(2);
    expect(new Date(second.next_attempt_at).getTime()).toBeGreaterThan(
      new Date(first.next_attempt_at).getTime(),
    );
  });

  it('skips a row whose next attempt is in the future', async () => {
    const row = await addEvent({
      productId: 'p1',
      slug: 'ring-four',
      skus: [],
    });
    await query(
      "UPDATE system.outbox SET next_attempt_at = now() + interval '1 hour' WHERE id = $1",
      [row.id],
    );

    await publisher.drain();

    expect(calls).toHaveLength(0);
  });

  it('records the failure when the request throws instead of answering', async () => {
    const row = await addEvent({
      productId: 'p1',
      slug: 'ring-five',
      skus: [],
    });
    global.fetch = (() =>
      Promise.reject(
        new Error('connection refused'),
      )) as unknown as typeof fetch;

    await publisher.drain();
    const after = await rowById(row.id);

    expect(after.sent_at).toBeNull();
    expect(after.last_error).toContain('connection refused');
  });

  it('gives up after too many attempts so a poisoned row stops burning requests', async () => {
    const row = await addEvent({ productId: 'p1', slug: 'ring-six', skus: [] });
    await query('UPDATE system.outbox SET attempts = 10 WHERE id = $1', [
      row.id,
    ]);

    await publisher.drain();

    expect(calls).toHaveLength(0);
    expect((await rowById(row.id)).sent_at).toBeNull();
  });

  it('gives the revalidation request a deadline so one hung web app cannot stall the queue', async () => {
    const row = await addEvent({
      productId: 'p1',
      slug: 'ring-hang',
      skus: [],
    });
    let seenSignal: AbortSignal | undefined;
    global.fetch = ((url: string, init: RequestInit) => {
      seenSignal = init.signal ?? undefined;

      return new Promise<Response>((resolve, reject) => {
        init.signal?.addEventListener('abort', () =>
          reject(new Error('The operation was aborted')),
        );
        setTimeout(() => resolve(new Response('{}', { status: 200 })), 30_000);
      });
    }) as unknown as typeof fetch;

    await publisher.drain();

    expect(seenSignal).toBeInstanceOf(AbortSignal);
    const after = await rowById(row.id);
    expect(after.sent_at).toBeNull();
    expect(after.attempts).toBe(1);
  }, 20_000);

  it('says so once when a row is abandoned, rather than losing it in silence', async () => {
    const row = await addEvent({
      productId: 'p1',
      slug: 'ring-dead',
      skus: [],
    });
    await query('UPDATE system.outbox SET attempts = 7 WHERE id = $1', [
      row.id,
    ]);
    respond = () => new Response('no', { status: 500 });
    const abandoned = jest.spyOn(publisher['logger'], 'error');

    await publisher.drain();

    expect((await rowById(row.id)).attempts).toBe(8);
    expect(abandoned).toHaveBeenCalledWith(expect.stringContaining(row.id));
  });

  it('drains several rows in one pass, oldest first', async () => {
    await addEvent({ productId: 'p1', slug: 'first', skus: [] });
    await addEvent({ productId: 'p2', slug: 'second', skus: [] });

    await publisher.drain();

    expect(
      calls.map(
        (call) =>
          (JSON.parse(call.init.body as string) as { slug: string }).slug,
      ),
    ).toEqual(['first', 'second']);
  });

  it('ignores event names it has no delivery for', async () => {
    await query(
      `INSERT INTO system.outbox (event_id, name, payload) VALUES (gen_random_uuid(), 'order.paid', '{}')`,
    );

    await publisher.drain();

    expect(calls).toHaveLength(0);
  });
});
