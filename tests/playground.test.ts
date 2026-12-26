/**
 * Runs the browser playground script against a real tRPC fetch handler, using a minimal DOM.
 */
import { describe, test, expect } from 'bun:test';
import { readFileSync } from 'fs';
import { join } from 'path';
import { initTRPC, tracked, TRPCError } from '@trpc/server';
import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import superjson from 'superjson';
import { z } from 'zod';
import { collectRoutes } from '../src/collect-routes';

const script = readFileSync(join(import.meta.dir, '../src/scripts.js'), 'utf-8');

function createRouter(transformer?: typeof superjson) {
  const t = initTRPC.create(transformer ? { transformer } : {});
  return t.router({
    user: t.procedure.output(z.object({ id: z.string() })).query(() => ({ id: '1' })),
    ticks: t.procedure.input(z.object({ from: z.number() })).subscription(async function* ({
      input
    }) {
      yield { n: input.from };
      yield tracked('7', { n: input.from + 1 });
    }),
    denied: t.procedure.subscription(async function* () {
      throw new TRPCError({ code: 'UNAUTHORIZED' });
    }),
    endless: t.procedure.subscription(async function* ({ signal }) {
      yield 'first';
      await new Promise(resolve => signal?.addEventListener('abort', resolve));
    })
  });
}

const headerRow = (key: string, value: string) => ({
  querySelector: (selector: string) => ({ value: selector.includes('key') ? key : value })
});

function loadPlayground(transformer?: typeof superjson, stored: Record<string, string> = {}) {
  const router = createRouter(transformer);
  const sentHeaders: Headers[] = [];
  const elements: Record<string, any> = {};
  const element = (id: string) =>
    (elements[id] ??= {
      html: '',
      children: [] as any[],
      get innerHTML() {
        return this.html;
      },
      // Assigning markup replaces any appended children, as in the DOM
      set innerHTML(value: string) {
        this.html = value;
        this.children = [];
      },
      appendChild(child: any) {
        this.children.push(child);
      },
      value: '',
      style: {},
      dataset: {},
      classList: { add() {}, remove() {}, toggle() {} },
      addEventListener() {},
      querySelectorAll: () => []
    });
  element('trpc-chips-user').dataset.route = 'user';
  const window: any = {
    TRPC_TRANSFORMER: transformer ? 'superjson' : undefined,
    TRPC_DEFAULT_BASE_URL: 'http://test/trpc',
    addEventListener() {}
  };
  const document = {
    getElementById: element,
    querySelector: () => null,
    querySelectorAll: (selector: string) =>
      selector === '.global-headers' ? [element('trpc-chips-user')] : [],
    addEventListener() {},
    createElement: () => {
      let text = '';
      const attributes: Record<string, string> = {};
      return {
        attributes,
        setAttribute: (name: string, value: string) => (attributes[name] = value),
        set textContent(value: string) {
          text = String(value);
        },
        get textContent() {
          return text;
        },
        get innerHTML() {
          return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        }
      };
    }
  };
  const storage: Record<string, string> = { ...stored };
  const localStorage = {
    getItem: (key: string) => storage[key] ?? null,
    setItem: (key: string, value: string) => (storage[key] = value),
    removeItem: (key: string) => delete storage[key]
  };
  const fetch = async (url: string, init: RequestInit) => {
    const request = new Request(url, init);
    sentHeaders.push(request.headers);
    return fetchRequestHandler({ endpoint: '/trpc', req: request, router });
  };

  new Function('window', 'document', 'localStorage', 'fetch', 'escapeHtml', script)(
    window,
    document,
    localStorage,
    fetch,
    (value: string) => window.escapeHtml(value)
  );

  return {
    window,
    element,
    sentHeaders,
    history: (routeId: string) => JSON.parse(storage['trpc-history-' + routeId] ?? '[]'),
    routes: collectRoutes(router)
  };
}

describe.each([
  ['default', undefined],
  ['superjson', superjson]
])('playground (%s transformer)', (_, transformer) => {
  test('validates the procedure output, not the tRPC envelope', async () => {
    const { window, element, routes } = loadPlayground(transformer);
    element('response-user').dataset.outputSchema = routes.find(
      r => r.path === 'user'
    )!.outputSchema;

    await window.testEndpoint('user', 'user', 'query');

    expect(element('response-user').innerHTML).toContain('Response matches');
  });

  test('sends global headers, overridden by endpoint headers', async () => {
    const { window, element, sentHeaders } = loadPlayground(transformer, {
      'trpc-docs-headers': '{"Authorization":"Bearer global","X-Team":"a"}'
    });
    element('headers-user').querySelectorAll = () => [headerRow('authorization', 'Bearer local')];

    await window.testEndpoint('user', 'user', 'query');

    expect(sentHeaders[0]!.get('authorization')).toBe('Bearer local');
    expect(sentHeaders[0]!.get('x-team')).toBe('a');
  });

  test('a chip switches a global header off for that endpoint only', async () => {
    const { window, element, sentHeaders } = loadPlayground(transformer, {
      'trpc-docs-headers': '{"Authorization":"Bearer global","X-Team":"a"}'
    });
    const chip = () => element('trpc-chips-user').children[1];

    chip().onclick();
    expect(chip().attributes['aria-pressed']).toBe('false');

    await window.testEndpoint('user', 'user', 'query');
    await window.testEndpoint('ticks', 'ticks', 'subscription');
    expect(sentHeaders[0]!.get('authorization')).toBeNull();
    expect(sentHeaders[0]!.get('x-team')).toBe('a');
    expect(sentHeaders[1]!.get('authorization')).toBe('Bearer global');

    chip().onclick();
    await window.testEndpoint('user', 'user', 'query');
    expect(sentHeaders[2]!.get('authorization')).toBe('Bearer global');
  });

  test('shows subscription events until the stream completes', async () => {
    const { window, element, history } = loadPlayground(transformer);
    element('input-ticks').value = '{"from": 1}';

    await window.testEndpoint('ticks', 'ticks', 'subscription');

    const html = element('response-ticks').innerHTML;
    expect(html).toContain('Completed');
    expect(html).toContain('"n": 1');
    expect(html).toContain('id: 7\n{\n  "n": 2');
    expect(history('ticks')[0]).toMatchObject({ ok: true, statusText: 'Completed' });
  });

  test('reports errors sent inside the stream', async () => {
    const { window, element, history } = loadPlayground(transformer);

    await window.testEndpoint('denied', 'denied', 'subscription');

    expect(element('response-denied').innerHTML).toContain('Error (401)');
    expect(history('denied')[0].ok).toBe(false);
  });

  test('a second click stops a running subscription', async () => {
    const { window, element } = loadPlayground(transformer);

    const running = window.testEndpoint('endless', 'endless', 'subscription');
    while (!element('response-endless').innerHTML.includes('first')) await Bun.sleep(5);
    expect(element('test-btn-endless').innerHTML).toContain('Stop');

    await window.testEndpoint('endless', 'endless', 'subscription');
    await running;

    expect(element('response-endless').innerHTML).toContain('Stopped');
    expect(element('test-btn-endless').innerHTML).toContain('Send Request');
  });
});
