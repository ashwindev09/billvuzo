import test from 'node:test';
import assert from 'node:assert/strict';

const BASE_URL = process.env.QA_BASE_URL || 'http://localhost:3000';

test('GET /api/health returns 200 JSON with Helmet security headers', async () => {
  const res = await fetch(`${BASE_URL}/api/health`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer');

  const body = (await res.json()) as { status?: string; uptime?: number; timestamp?: string };
  assert.equal(body.status, 'ok');
  assert.equal(typeof body.uptime, 'number');
  assert.equal(typeof body.timestamp, 'string');
});

test('GET /api/auth/google/status reports unauthenticated without cookies', async () => {
  const res = await fetch(`${BASE_URL}/api/auth/google/status`);
  assert.equal(res.status, 200);
  const body = (await res.json()) as { isAuthenticated?: boolean };
  assert.equal(body.isAuthenticated, false);
});

test('GET /api/auth/google/url returns OAuth URL or 503 when credentials unconfigured', async () => {
  const res = await fetch(`${BASE_URL}/api/auth/google/url`);
  if (res.status === 503) {
    const body = (await res.json()) as { error?: string };
    assert.match(body.error || '', /Google Sheets OAuth credentials/i);
    return;
  }
  assert.equal(res.status, 200);
  const body = (await res.json()) as { url?: string };
  assert.equal(typeof body.url, 'string');
  assert.ok(body.url?.includes('state='), 'Expected OAuth URL to contain state parameter');

  const setCookie = res.headers.get('set-cookie') || '';
  assert.ok(setCookie.includes('google_oauth_state='), 'Expected google_oauth_state cookie');
  assert.ok(/httponly/i.test(setCookie), 'Expected HttpOnly attribute');
  assert.ok(/samesite=none/i.test(setCookie), 'Expected SameSite=None attribute');
  assert.ok(/secure/i.test(setCookie), 'Expected Secure attribute');
  assert.ok(!/partitioned/i.test(setCookie), 'Expected no Partitioned attribute');
});

test('GET /api/auth/google/callback rejects mismatched OAuth state with 403', async () => {
  const res = await fetch(`${BASE_URL}/api/auth/google/callback?code=fake&state=wrong`);
  assert.equal(res.status, 403);
  const text = await res.text();
  assert.match(text, /Invalid OAuth state/i);
});

test('GET /api/auth/google/callback rejects missing code with 400', async () => {
  const res = await fetch(`${BASE_URL}/api/auth/google/callback?state=abc`);
  assert.equal(res.status, 400);
  const text = await res.text();
  assert.match(text, /No code provided/i);
});

test('GET /api/health omits ACAO header for untrusted cross-origin requests', async () => {
  const res = await fetch(`${BASE_URL}/api/health`, {
    headers: { Origin: 'https://evil.example.com' },
  });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), null);
});

test('POST /api/export/google-sheets blocks cross-origin requests with 403', async () => {
  const res = await fetch(`${BASE_URL}/api/export/google-sheets`, {
    method: 'POST',
    headers: {
      Origin: 'https://evil.example.com',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ data: [{ a: 1 }], title: 'Test' }),
  });
  assert.equal(res.status, 403);
  const body = (await res.json()) as { error?: string };
  assert.match(body.error || '', /Cross-origin/i);
});

test('POST /api/export/google-sheets rejects unauthenticated same-origin requests with 401', async () => {
  const res = await fetch(`${BASE_URL}/api/export/google-sheets`, {
    method: 'POST',
    headers: {
      Origin: BASE_URL,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ data: [{ a: 1 }], title: 'Test' }),
  });
  assert.equal(res.status, 401);
  const body = (await res.json()) as { error?: string };
  assert.match(body.error || '', /Not authenticated/i);
});

test('POST /api/export/google-sheets returns clean 400 JSON on malformed JSON body', async () => {
  const res = await fetch(`${BASE_URL}/api/export/google-sheets`, {
    method: 'POST',
    headers: {
      Origin: BASE_URL,
      'Content-Type': 'application/json',
    },
    body: '{bad json',
  });
  assert.equal(res.status, 400);
  const body = (await res.json()) as { error?: { message?: string }; stack?: string };
  assert.equal(body.error?.message, 'Invalid request body');
  assert.equal(body.stack, undefined);
});

test('GET /api/nonexistent-qa-route returns 404 JSON instead of SPA HTML', async () => {
  const res = await fetch(`${BASE_URL}/api/nonexistent-qa-route`);
  assert.equal(res.status, 404);
  const contentType = res.headers.get('content-type') || '';
  assert.match(contentType, /application\/json/i);
  const body = (await res.json()) as { error?: { message?: string } };
  assert.equal(body.error?.message, 'API endpoint not found');
});

test('GET /api/auth/google/status clears malformed cookie and reports unauthenticated', async () => {
  const res = await fetch(`${BASE_URL}/api/auth/google/status`, {
    headers: { Cookie: 'google_tokens={corrupt-json' },
  });
  assert.equal(res.status, 200);
  const body = (await res.json()) as { isAuthenticated?: boolean };
  assert.equal(body.isAuthenticated, false);
  const setCookie = res.headers.get('set-cookie') || '';
  assert.ok(setCookie.includes('google_tokens='), 'Expected malformed cookie to be cleared');
});

test('POST /api/export/google-sheets returns 401 and clears malformed cookie', async () => {
  const res = await fetch(`${BASE_URL}/api/export/google-sheets`, {
    method: 'POST',
    headers: {
      Origin: BASE_URL,
      'Content-Type': 'application/json',
      Cookie: 'google_tokens=not-json',
    },
    body: JSON.stringify({ data: [{ a: 1 }], title: 'Test' }),
  });
  assert.equal(res.status, 401);
  const body = (await res.json()) as { error?: string };
  assert.match(body.error || '', /Invalid session cookie/i);
  const setCookie = res.headers.get('set-cookie') || '';
  assert.ok(setCookie.includes('google_tokens='), 'Expected malformed cookie to be cleared');
});

test('GET / serves Billvuz SPA HTML', async () => {
  const res = await fetch(`${BASE_URL}/`);
  assert.equal(res.status, 200);
  const contentType = res.headers.get('content-type') || '';
  assert.match(contentType, /text\/html/i);
  const html = await res.text();
  assert.match(html, /<title>Billvuz/i);
});

test('GET /favicon.ico returns 200 instead of 404', async () => {
  const res = await fetch(`${BASE_URL}/favicon.ico`);
  assert.equal(res.status, 200);
  const contentType = res.headers.get('content-type') || '';
  assert.match(contentType, /image\/png/i);
});

test('GET /api/ai/quota returns 404 JSON after AI Assistant removal', async () => {
  const res = await fetch(`${BASE_URL}/api/ai/quota`);
  assert.equal(res.status, 404);
  const contentType = res.headers.get('content-type') || '';
  assert.match(contentType, /application\/json/i);
  const body = (await res.json()) as { error?: { message?: string } };
  assert.equal(body.error?.message, 'API endpoint not found');
});

test('POST /api/ai/assistant returns 404 JSON after AI Assistant removal', async () => {
  const res = await fetch(`${BASE_URL}/api/ai/assistant`, {
    method: 'POST',
    headers: {
      Origin: BASE_URL,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ question: 'profit?' }),
  });
  assert.equal(res.status, 404);
  const contentType = res.headers.get('content-type') || '';
  assert.match(contentType, /application\/json/i);
  const body = (await res.json()) as { error?: { message?: string } };
  assert.equal(body.error?.message, 'API endpoint not found');
});

test('GET /api/auth/google/url blocks cross-origin requests with 403', async () => {
  const res = await fetch(`${BASE_URL}/api/auth/google/url`, {
    headers: { Origin: 'https://evil.example.com' },
  });
  assert.equal(res.status, 403);
  const body = (await res.json()) as { error?: string };
  assert.match(body.error || '', /Cross-origin/i);
});

test('POST /api/export/google-sheets blocks cross-origin Referer without Origin header', async () => {
  const res = await fetch(`${BASE_URL}/api/export/google-sheets`, {
    method: 'POST',
    headers: {
      Referer: 'https://evil.example.com/attack.html',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ data: [{ a: 1 }], title: 'Test' }),
  });
  assert.equal(res.status, 403);
  const body = (await res.json()) as { error?: string };
  assert.match(body.error || '', /Cross-origin/i);
});

test('GET /api/auth/google/status clears empty token object {} and reports unauthenticated', async () => {
  const res = await fetch(`${BASE_URL}/api/auth/google/status`, {
    headers: { Cookie: 'google_tokens={}' },
  });
  assert.equal(res.status, 200);
  const body = (await res.json()) as { isAuthenticated?: boolean };
  assert.equal(body.isAuthenticated, false);
  const setCookie = res.headers.get('set-cookie') || '';
  assert.ok(setCookie.includes('google_tokens='), 'Expected empty google_tokens cookie to be cleared');
});

test('GET /api/auth/google/callback handles popup error=access_denied cleanly while rejecting code-less requests without error', async () => {
  const deniedRes = await fetch(`${BASE_URL}/api/auth/google/callback?error=access_denied`);
  assert.equal(deniedRes.status, 400);
  const deniedHtml = await deniedRes.text();
  assert.match(deniedHtml, /GOOGLE_AUTH_ERROR/);
  assert.match(deniedHtml, /Google authorization was cancelled\./);

  const mismatchedErrorRes = await fetch(`${BASE_URL}/api/auth/google/callback?error=access_denied&state=wrong`, {
    headers: { Cookie: 'google_oauth_state=expected_state_123' },
  });
  assert.equal(mismatchedErrorRes.status, 403);

  const emptyRes = await fetch(`${BASE_URL}/api/auth/google/callback?state=abc`);
  assert.equal(emptyRes.status, 400);
  const emptyText = await emptyRes.text();
  assert.match(emptyText, /No code provided/i);
});

test('POST /api/auth/google/disconnect enforces same-origin CSRF check and clears OAuth cookies', async () => {
  const csrfRes = await fetch(`${BASE_URL}/api/auth/google/disconnect`, {
    method: 'POST',
    headers: { Origin: 'https://evil.example.com' },
  });
  assert.equal(csrfRes.status, 403);

  const okRes = await fetch(`${BASE_URL}/api/auth/google/disconnect`, {
    method: 'POST',
    headers: {
      Origin: BASE_URL,
      Cookie: 'google_tokens={"access_token":"dummy"}; google_oauth_state=abc',
    },
  });
  assert.equal(okRes.status, 200);
  const body = (await okRes.json()) as { success?: boolean; isAuthenticated?: boolean };
  assert.equal(body.success, true);
  assert.equal(body.isAuthenticated, false);
  const setCookie = okRes.headers.get('set-cookie') || '';
  assert.ok(setCookie.includes('google_tokens='), 'Expected google_tokens cookie to be cleared');
  assert.ok(setCookie.includes('google_oauth_state='), 'Expected google_oauth_state cookie to be cleared');
});

test('POST /api/export/google-sheets validates rows and payload shape before touching Google APIs', async () => {
  const headers = {
    Origin: BASE_URL,
    'Content-Type': 'application/json',
    Cookie: `google_tokens=${encodeURIComponent(JSON.stringify({ access_token: 'fake-token' }))}`,
  };

  const arrayBodyRes = await fetch(`${BASE_URL}/api/export/google-sheets`, {
    method: 'POST',
    headers,
    body: JSON.stringify([{ a: 1 }]),
  });
  assert.equal(arrayBodyRes.status, 400);
  assert.match(((await arrayBodyRes.json()) as { error?: string }).error || '', /Invalid request body/i);

  const badRowRes = await fetch(`${BASE_URL}/api/export/google-sheets`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ data: [{ ok: 1 }, null], title: 'Bad Rows' }),
  });
  assert.equal(badRowRes.status, 400);
  assert.match(((await badRowRes.json()) as { error?: string }).error || '', /Invalid data rows/i);

  const emptyHeaderRowRes = await fetch(`${BASE_URL}/api/export/google-sheets`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ data: [{}], title: 'Empty Object Row' }),
  });
  assert.equal(emptyHeaderRowRes.status, 400);
  assert.match(((await emptyHeaderRowRes.json()) as { error?: string }).error || '', /Invalid data rows/i);

  const oversizedRows = Array.from({ length: 5001 }, () => ({ a: 1 }));
  const tooManyRowsRes = await fetch(`${BASE_URL}/api/export/google-sheets`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ data: oversizedRows, title: 'Too Many Rows' }),
  });
  assert.equal(tooManyRowsRes.status, 400);
  assert.match(((await tooManyRowsRes.json()) as { error?: string }).error || '', /5,000/);
});

test('auth and export routes send no-store caching headers and crawler endpoints reject spoofed host headers', async () => {
  const statusRes = await fetch(`${BASE_URL}/api/auth/google/status`);
  assert.equal(statusRes.status, 200);
  assert.match(statusRes.headers.get('cache-control') || '', /no-store/i);

  const exportRes = await fetch(`${BASE_URL}/api/export/google-sheets`, {
    method: 'POST',
    headers: { Origin: BASE_URL, 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: [{ a: 1 }] }),
  });
  assert.equal(exportRes.status, 401);
  assert.match(exportRes.headers.get('cache-control') || '', /no-store/i);

  const injectedHost = 'evil.example.com"><script>alert(1)</script>';
  const sitemapRes = await fetch(`${BASE_URL}/sitemap.xml`, {
    headers: { 'X-Forwarded-Host': injectedHost },
  });
  assert.equal(sitemapRes.status, 200);
  const sitemapBody = await sitemapRes.text();
  assert.doesNotMatch(sitemapBody, /<script>|evil\.example\.com/i);

  const robotsRes = await fetch(`${BASE_URL}/robots.txt`, {
    headers: { 'X-Forwarded-Host': 'evil.example.com@trusted.test' },
  });
  assert.equal(robotsRes.status, 200);
  const robotsBody = await robotsRes.text();
  assert.doesNotMatch(robotsBody, /evil\.example\.com/i);
});


