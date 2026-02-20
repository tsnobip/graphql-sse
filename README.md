# @graphile-contrib/graphql-sse

PostGraphile v5 preset for GraphQL over Server-Sent Events (SSE).

In PostGraphile v5, SSE is served by Grafserv. This package provides a tiny preset wrapper that configures the SSE endpoint path via `grafserv.eventStreamPath`.

## Install

```bash
npm install --save postgraphile @graphile-contrib/graphql-sse
```

or

```bash
yarn add postgraphile @graphile-contrib/graphql-sse
```

## Usage

### `graphile.config.ts`

```ts
import { PostGraphileAmberPreset } from 'postgraphile/presets/amber';
import GraphQLSSEPreset from '@graphile-contrib/graphql-sse';

const preset = {
  extends: [PostGraphileAmberPreset, GraphQLSSEPreset],
} satisfies GraphileConfig.Preset;

export default preset;
```

By default, this preset sets:

- `grafserv.eventStreamPath = '/graphql/stream'`

### Custom SSE path

```ts
import { PostGraphileAmberPreset } from 'postgraphile/presets/amber';
import { makeGraphQLSSEPreset } from '@graphile-contrib/graphql-sse';

const preset = {
  extends: [
    PostGraphileAmberPreset,
    makeGraphQLSSEPreset({ eventStreamPath: '/sse' }),
  ],
} satisfies GraphileConfig.Preset;

export default preset;
```

## Example Subscription Plugin

See `scripts/sse-smoke/status-subscription-plugin.js` for a complete `Subscription.status` example that emits `"ok"` every second using `extendSchema` + `listen(...)`.

The same module powers the integration smoke test in `scripts/sse-smoke/`.

To run the smoke test locally:

```bash
yarn test:sse-smoke
```

## Notes

- This package targets PostGraphile v5 only.
- Runtime SSE handling is provided by Grafserv/PostGraphile v5.
- Clients can discover the stream endpoint via `X-GraphQL-Event-Stream`.
- If you want the schema event stream to be active, enable `grafserv.watch: true`.
