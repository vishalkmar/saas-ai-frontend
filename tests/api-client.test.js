import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiError, api, setAccessToken } from '@/lib/api-client.js';

function mockFetch(response) {
  const spy = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', spy);
  return spy;
}

function jsonResponse(body, { status = 200, headers = {} } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': 'application/json', ...headers }),
    json: async () => body,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  setAccessToken(null);
});

describe('api-client: successful requests', () => {
  it('calls the versioned path and returns the parsed body', async () => {
    const fetchSpy = mockFetch(jsonResponse({ status: 'ok' }));

    await expect(api.get('/health')).resolves.toEqual({ status: 'ok' });

    const [url, init] = fetchSpy.mock.calls[0];
    expect(url.pathname).toBe('/v1/health');
    expect(init.method).toBe('GET');
  });

  it('serialises a JSON body and sets the content type', async () => {
    const fetchSpy = mockFetch(jsonResponse({ id: 'lead_1' }));

    await api.post('/admin/leads', { companyName: 'Acme' });

    const [, init] = fetchSpy.mock.calls[0];
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(init.body)).toEqual({ companyName: 'Acme' });
  });

  it('omits empty query params instead of sending blank filters', async () => {
    const fetchSpy = mockFetch(jsonResponse([]));

    await api.get('/admin/leads', { query: { stage: 'NEW', owner: '', page: undefined } });

    const [url] = fetchSpy.mock.calls[0];
    expect(url.searchParams.get('stage')).toBe('NEW');
    expect(url.searchParams.has('owner')).toBe(false);
    expect(url.searchParams.has('page')).toBe(false);
  });

  it('attaches the bearer token once one is set', async () => {
    const fetchSpy = mockFetch(jsonResponse({}));
    setAccessToken('token-123');

    await api.get('/tenant/profile');

    expect(fetchSpy.mock.calls[0][1].headers.Authorization).toBe('Bearer token-123');
  });

  it('returns null for 204 No Content rather than trying to parse a body', async () => {
    mockFetch({ ok: true, status: 204, headers: new Headers(), json: async () => null });
    await expect(api.delete('/api-keys/key_1')).resolves.toBeNull();
  });
});

describe('api-client: error decoding', () => {
  it('sends binary uploads unchanged while retaining authentication', async () => {
    const fetchSpy = mockFetch(jsonResponse({ data: { mediaKey: 'asset' } }));
    setAccessToken('upload-token');
    const file = new Blob(['file bytes'], { type: 'image/png' });
    await api.post('/bots/media', file, {
      binary: true,
      headers: { 'Content-Type': 'application/octet-stream' },
    });
    expect(fetchSpy.mock.calls[0][1].body).toBe(file);
    expect(fetchSpy.mock.calls[0][1].headers.Authorization).toBe('Bearer upload-token');
    expect(fetchSpy.mock.calls[0][1].headers['Content-Type']).toBe('application/octet-stream');
  });
  it('turns the API error envelope into an ApiError with its code intact', async () => {
    mockFetch(
      jsonResponse(
        {
          error: {
            code: 'QUOTA_EXCEEDED',
            message: 'You have used your plan allowance for this billing period.',
            details: { metric: 'MESSAGES', limit: 25000 },
            requestId: 'req-abc',
          },
        },
        { status: 402 },
      ),
    );

    const error = await api.get('/chat').catch((e) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(402);
    expect(error.code).toBe('QUOTA_EXCEEDED');
    expect(error.details).toEqual({ metric: 'MESSAGES', limit: 25000 });
    expect(error.requestId).toBe('req-abc');
  });

  it('flags auth failures so they can be handled globally', async () => {
    mockFetch(jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'nope' } }, { status: 401 }));

    const error = await api.get('/tenant/profile').catch((e) => e);
    expect(error.isAuthError).toBe(true);
  });

  it('falls back to the x-request-id header when the body has no envelope', async () => {
    mockFetch({
      ok: false,
      status: 502,
      headers: new Headers({ 'content-type': 'text/html', 'x-request-id': 'req-from-header' }),
      json: async () => null,
    });

    const error = await api.get('/chat').catch((e) => e);
    expect(error.code).toBe('UNKNOWN_ERROR');
    expect(error.requestId).toBe('req-from-header');
  });

  it('reports a transport failure as a network error, not a crash', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    const error = await api.get('/health').catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.isNetworkError).toBe(true);
    expect(error.status).toBe(0);
  });

  it('rethrows an abort so React Query can cancel cleanly', async () => {
    const abort = Object.assign(new Error('aborted'), { name: 'AbortError' });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(abort));

    await expect(api.get('/health')).rejects.toThrow('aborted');
  });
});

describe('api-client: keeping the session', () => {
  it('sends one refresh however many ask at once: a second use of the token ends the session', async () => {
    const fetchSpy = mockFetch(jsonResponse({ accessToken: 'next' }));
    const both = await Promise.all([api.post('/auth/refresh', {}), api.post('/auth/refresh', {})]);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(both).toEqual([{ accessToken: 'next' }, { accessToken: 'next' }]);
    // Later is a new refresh, not the old answer.
    await api.post('/auth/refresh', {});
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('says so when there is no session', async () => {
    mockFetch(jsonResponse({ error: { code: 'UNAUTHORIZED' } }, { status: 401 }));
    await expect(api.post('/auth/refresh', {})).rejects.toMatchObject({ status: 401 });
  });
});

it('says why a form was refused, instead of the catch-all', async () => {
  mockFetch(
    jsonResponse(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'The request payload failed validation.',
          details: [{ path: 'pricing.monthlyPriceMinor', message: 'Number must be less than or equal to 100000000000' }],
        },
      },
      { status: 422 },
    ),
  );
  const error = await api.post('/x', {}).catch((e) => e);
  expect(error.message).toBe('Please check the form: Number must be less than or equal to 100000000000');
  expect(error.details).toHaveLength(1);
});
