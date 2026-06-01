// WO-018: Fetch API interception — patchFetch and wrapFetch modes
import type { QueueEngine } from '../queue/queue-engine.js';
import type { FlushController } from '../queue/flush-controller.js';
import type { CapturePolicy } from '../types/interfaces.js';

type FetchFn = typeof fetch;

export interface FetchInterceptorOptions {
  readonly engine: QueueEngine;
  readonly controller: FlushController;
  readonly policy?: CapturePolicy;
}

function shouldCapture(status: number, policy: CapturePolicy): boolean {
  const codes = policy.failCodes ?? [0, 408, 429, 500, 502, 503, 504];
  if (!codes.includes(status)) return false;
  return !(policy.failCodeExceptions?.includes(status) ?? false);
}

function wrapFetch(original: FetchFn, opts: FetchInterceptorOptions): FetchFn {
  return async function interceptedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const headers: Record<string, string> = {};
    const rawHeaders = init?.headers ?? (input instanceof Request ? input.headers : undefined);
    if (rawHeaders) {
      if (rawHeaders instanceof Headers) {
        rawHeaders.forEach((v, k) => { headers[k] = v; });
      } else if (Array.isArray(rawHeaders)) {
        for (const [k, v] of rawHeaders) headers[k] = v;
      } else {
        Object.assign(headers, rawHeaders);
      }
    }

    let response: Response;
    let networkError = false;
    try {
      response = await original(input, init);
    } catch (err) {
      networkError = true;
      await opts.engine.add({ url, method, headers, body: init?.body });
      throw err;
    }

    if (!networkError) {
      const policy = opts.policy ?? {};
      if (shouldCapture(response.status, policy)) {
        await opts.engine.add({ url, method, headers, body: init?.body });
      } else if (response.ok) {
        void opts.controller.flush();
      }
    }

    return response;
  };
}

export class FetchInterceptor {
  #original: FetchFn | null = null;
  readonly #opts: FetchInterceptorOptions;

  constructor(opts: FetchInterceptorOptions) {
    this.#opts = opts;
  }

  patchFetch(): void {
    if (this.#original !== null) return;
    this.#original = globalThis.fetch;
    globalThis.fetch = wrapFetch(this.#original, this.#opts);
  }

  unpatchFetch(): void {
    if (this.#original === null) return;
    globalThis.fetch = this.#original;
    this.#original = null;
  }

  wrapFetch(original: FetchFn): FetchFn {
    return wrapFetch(original, this.#opts);
  }

  get isPatched(): boolean {
    return this.#original !== null;
  }
}
