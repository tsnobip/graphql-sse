'use strict';

const { createServer } = require('node:http');
const { postgraphile } = require('postgraphile');
const { PostGraphileAmberPreset } = require('postgraphile/presets/amber');
const { makePgService } = require('postgraphile/adaptors/pg');
const { execute, subscribe } = require('postgraphile/grafast');
const { createClient, createHandler } = require('graphql-sse');
const sse = require('../../lib/index.js');
const {
  createStatusPubsub,
  createStatusSubscriptionPlugin,
} = require('./status-subscription-plugin');

const host = process.env.PGL_HOST || '127.0.0.1';
const port = Number(process.env.PGL_PORT || 5678);
const connectionString =
  process.env.DATABASE_URL ||
  'postgres://postgres:postgres@127.0.0.1:5432/postgres';
const superuserConnectionString =
  process.env.SUPERUSER_DATABASE_URL || connectionString;

async function waitForServer(url, timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2_000) });
      await res.arrayBuffer();
      if (res.ok || res.status === 405) return;
    } catch (_e) {
      // Keep retrying until timeout.
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  throw new Error(`Timed out waiting for server readiness at ${url}`);
}

async function runSseSmokeTest() {
  const statusPubsub = createStatusPubsub();
  const statusSubscriptionPlugin = createStatusSubscriptionPlugin();

  const preset = {
    extends: [PostGraphileAmberPreset, sse.default],
    plugins: [statusSubscriptionPlugin],
    pgServices: [
      makePgService({
        connectionString,
        superuserConnectionString,
        schemas: ['public'],
      }),
    ],
    grafast: {
      context() {
        return { statusPubsub };
      },
    },
  };

  const pgl = postgraphile(preset);
  const handler = createHandler({
    execute,
    subscribe,
    schema: () => pgl.getSchema(),
    context: () => ({ statusPubsub }),
  });

  const server = createServer(async (incomingRequest, outgoingResponse) => {
    const url = new URL(
      incomingRequest.url || '/',
      `http://${incomingRequest.headers.host || `${host}:${port}`}`,
    );

    if (url.pathname === '/health') {
      outgoingResponse.statusCode = 200;
      outgoingResponse.end('ok');
      return;
    }

    if (url.pathname !== '/graphql/stream') {
      outgoingResponse.statusCode = 404;
      outgoingResponse.end('Not Found');
      return;
    }

    const headers = new Headers();
    for (const [key, value] of Object.entries(incomingRequest.headers)) {
      if (typeof value === 'string') {
        headers.set(key, value);
      } else if (Array.isArray(value)) {
        headers.set(key, value.join(', '));
      }
    }

    const request = {
      method: incomingRequest.method,
      url: url.pathname + url.search,
      headers,
      body: async () => {
        const chunks = [];
        for await (const chunk of incomingRequest) {
          chunks.push(chunk);
        }
        return Buffer.concat(chunks).toString('utf8');
      },
    };

    const [body, init] = await handler(request);
    outgoingResponse.statusCode = init?.status || 200;
    if (init?.statusText) {
      outgoingResponse.statusMessage = init.statusText;
    }

    const responseHeaders = init?.headers || {};
    for (const [key, value] of Object.entries(responseHeaders)) {
      if (value != null) {
        outgoingResponse.setHeader(key, value);
      }
    }

    if (body == null) {
      outgoingResponse.end();
      return;
    }

    if (typeof body === 'string') {
      outgoingResponse.end(body);
      return;
    }

    if (Symbol.asyncIterator in body) {
      for await (const chunk of body) {
        outgoingResponse.write(chunk);
      }
      outgoingResponse.end();
      return;
    }

    outgoingResponse.end(String(body));
  });

  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, host, resolve);
    });

    await waitForServer(`http://${host}:${port}/health`);

    const client = createClient({
      url: `http://${host}:${port}/graphql/stream`,
    });

    const subscription = client.iterate({
      query: 'subscription { status }',
    });

    const { value, done } = await Promise.race([
      subscription.next(),
      new Promise((_, reject) => {
        setTimeout(
          () =>
            reject(
              new Error("Timed out waiting for subscription payload 'ok'"),
            ),
          8_000,
        );
      }),
    ]);

    await subscription.return?.();

    if (done || value?.data?.status !== 'ok') {
      throw new Error(
        `Unexpected first subscription payload: ${JSON.stringify(value)}`,
      );
    }

    console.log("Network subscription OK: received 'ok'");
  } finally {
    await new Promise((resolve) => {
      if (!server.listening) return resolve();
      if (typeof server.closeAllConnections === 'function') {
        server.closeAllConnections();
      }
      server.close(() => resolve());
    });
    await pgl.release();
  }
}

module.exports = {
  runSseSmokeTest,
};
