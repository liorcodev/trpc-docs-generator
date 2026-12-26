import { describe, test, expect } from 'bun:test';
import { initTRPC } from '@trpc/server';
import { z } from 'zod';
import { collectRoutes } from '../src/collect-routes';
import { generateDocsHtml } from '../src/generate-html';
import { type RouteMeta } from '../src/types';
import { getRoute } from './_helpers';

const t = initTRPC.meta<RouteMeta>().create();

const router = t.router({
  queryProc: t.procedure
    .meta({
      name: 'Get Item',
      docs: { description: 'Fetches an item', tags: ['items'], auth: true }
    })
    .input(z.object({ id: z.string() }))
    .query(() => ''),
  mutProc: t.procedure.input(z.object({ name: z.string() })).mutation(() => ({ id: 1 })),
  noInput: t.procedure.query(() => 'ok')
});

describe('input schemas', () => {
  const inputRouter = t.router({
    chained: t.procedure
      .input(z.object({ a: z.string() }))
      .input(z.object({ b: z.number() }))
      .query(() => ''),
    defaults: t.procedure.input(z.object({ page: z.number().default(1) })).query(() => '')
  });
  const routes = collectRoutes(inputRouter);

  test('chained .input() calls are all documented', () => {
    const route = getRoute(routes, 'chained');
    expect(JSON.parse(route.inputExample!)).toEqual({ a: 'string', b: 0 });
    expect(route.inputTypeScript).toContain('a: string');
    expect(route.inputTypeScript).toContain('b: number');
  });

  test('fields with .default() are optional', () => {
    const route = getRoute(routes, 'defaults');
    expect(route.inputTypeScript).toContain('page?: number');
    expect(route.inputOptionalFields?.map(f => f.name)).toEqual(['page']);
  });
});

describe('HTML escaping', () => {
  test('metadata and title cannot inject markup', () => {
    const escapingRouter = t.router({
      xss: t.procedure
        .meta({
          name: '<i>name</i>',
          docs: {
            description: 'Returns List<User>',
            tags: ['"><b>tag'],
            auth: true,
            roles: ['<role>']
          }
        })
        .query(() => '')
    });
    const html = generateDocsHtml(collectRoutes(escapingRouter), { title: '<u>title</u>' });

    for (const raw of ['<i>name', 'List<User>', '"><b>tag', '<role>', '<u>title']) {
      expect(html).not.toContain(raw);
    }
    expect(html).toContain('Returns List&lt;User&gt;');
  });
});

describe('route metadata', () => {
  test('query procedure has type "query"', () => {
    expect(getRoute(collectRoutes(router), 'queryProc').type).toBe('query');
  });

  test('mutation procedure has type "mutation"', () => {
    expect(getRoute(collectRoutes(router), 'mutProc').type).toBe('mutation');
  });

  test('meta fields are extracted correctly', () => {
    const route = getRoute(collectRoutes(router), 'queryProc');
    expect(route.meta?.name).toBe('Get Item');
    expect(route.meta?.docs?.description).toBe('Fetches an item');
    expect(route.meta?.docs?.tags).toEqual(['items']);
    expect(route.meta?.docs?.auth).toBe(true);
  });

  test('procedure without .meta() has undefined meta', () => {
    expect(getRoute(collectRoutes(router), 'mutProc').meta).toBeUndefined();
  });

  test('procedure without .input() has undefined inputSchema', () => {
    expect(getRoute(collectRoutes(router), 'noInput').inputSchema).toBeUndefined();
  });

  test('procedure without .input() has undefined inputExample', () => {
    expect(getRoute(collectRoutes(router), 'noInput').inputExample).toBeUndefined();
  });

  test('all routes are collected', () => {
    const paths = collectRoutes(router).map(r => r.path);
    expect(paths).toContain('queryProc');
    expect(paths).toContain('mutProc');
    expect(paths).toContain('noInput');
  });
});
