import { describe, test, expect } from 'bun:test';
import { initTRPC } from '@trpc/server';
import { z } from 'zod';
import { collectRoutes } from '../src/collect-routes';
import { getRoute, inputExample } from './_helpers';

const t = initTRPC.create();

const constrained = z.object({
  email: z.email(),
  uuid: z.uuid(),
  uuidv7: z.uuidv7(),
  guid: z.guid(),
  url: z.url(),
  datetime: z.iso.datetime(),
  date: z.iso.date(),
  duration: z.iso.duration(),
  hostname: z.hostname(),
  ipv4: z.ipv4(),
  ipv6: z.ipv6(),
  cidrv4: z.cidrv4(),
  cidrv6: z.cidrv6(),
  base64: z.base64(),
  base64url: z.base64url(),
  jwt: z.jwt(),
  e164: z.e164(),
  cuid: z.cuid(),
  cuid2: z.cuid2(),
  ulid: z.ulid(),
  nanoid: z.nanoid(),
  xid: z.xid(),
  ksuid: z.ksuid(),
  emoji: z.emoji(),
  longText: z.string().min(12),
  shortText: z.string().max(3),
  exactText: z.string().length(10),
  int: z.int(),
  positive: z.number().positive(),
  negative: z.int().negative(),
  atLeast: z.number().min(5),
  atMost: z.number().max(-5),
  fraction: z.number().gt(0).lt(1),
  aboveDecimal: z.int().gt(1.5),
  stepped: z.number().min(7).multipleOf(5),
  steppedDown: z.number().max(-7).multipleOf(5),
  numericEnum: z.enum({ one: 1, two: 2 }),
  list: z.array(z.email()).min(2),
  nullable: z.email().nullable()
});

const router = t.router({
  constrained: t.procedure.input(constrained).query(() => ''),
  defaults: t.procedure
    .input(
      z.object({
        limit: z.number().default(20),
        filter: z.object({ tags: z.array(z.string()) }).default({ tags: ['news'] })
      })
    )
    .query(() => '')
});

describe('example values', () => {
  test('pre-filled input passes the validator it was generated from', () => {
    const example = inputExample(collectRoutes(router), 'constrained');
    const result = constrained.safeParse(example);

    expect(result.error?.issues ?? []).toEqual([]);
  });

  test('optional fields are offered with their .default() value', () => {
    const fields = getRoute(collectRoutes(router), 'defaults').inputOptionalFields!;

    expect(fields.map(f => [f.name, JSON.parse(f.example)])).toEqual([
      ['limit', 20],
      ['filter', { tags: ['news'] }]
    ]);
  });
});
