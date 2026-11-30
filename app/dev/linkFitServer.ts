/**
 * Dev-server only (`npm run dev`): the link-fit test page at /dev/link-fit and its
 * endpoints. `apply: 'serve'` keeps all of this out of `npm run build`; the page
 * (dev/link-fit.html) isn't a build input. Playwright, the Anthropic SDK, onnx and
 * sharp are loaded inside the handlers only, so vite.config.ts stays plain Node.
 *
 * Every request body goes through checkRequest (src/dev/linkFit/requests.ts): links,
 * photo URLs and a run-log entry only, never the body's measurements.
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin, ViteDevServer } from 'vite';
import type { Route } from '../src/dev/linkFit/requests';

type Requests = typeof import('../src/dev/linkFit/requests');

/** Reads, photos and the run log live here (git-ignored by /photo-sources/*). */
export const LINK_FIT_DIR = 'photo-sources/link-fit';

export function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

const MAX_BODY = 1_000_000;

async function readBody(req: IncomingMessage): Promise<unknown> {
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > MAX_BODY) throw new Error('Request too large');
  }
  return JSON.parse(text);
}

/** The request's JSON body, checked for its route; replies 400 itself and returns null when it fails. */
export async function checkedBody(
  server: ViteDevServer,
  route: Route,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<Record<string, unknown> | null> {
  const { checkRequest } = (await server.ssrLoadModule('/src/dev/linkFit/requests.ts')) as Requests;
  let raw: unknown;
  try {
    raw = await readBody(req);
  } catch (e) {
    send(res, 400, { ok: false, reason: 'error', message: String(e) });
    return null;
  }
  const checked = checkRequest(route, raw);
  if (!checked.ok) {
    send(res, 400, { ok: false, reason: 'error', message: checked.error });
    return null;
  }
  return checked.body;
}

export function linkFitDevServer(): Plugin {
  return {
    name: 'choudo-link-fit-dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? '';
        if (req.method === 'GET' && /^\/dev\/link-fit\/?(\?|$)/.test(url)) {
          req.url = url.replace(/^\/dev\/link-fit\/?/, '/dev/link-fit.html');
          return next();
        }
        next();
      });
    },
  };
}
