import type {} from 'postgraphile';

export interface GraphQLSSEOptions {
  eventStreamPath?: string;
}

const DEFAULT_EVENT_STREAM_PATH = '/graphql/stream';

export function makeGraphQLSSEPreset(
  options: GraphQLSSEOptions = {},
): GraphileConfig.Preset {
  return {
    grafserv: {
      eventStreamPath: options.eventStreamPath ?? DEFAULT_EVENT_STREAM_PATH,
    },
  };
}

const GraphQLSSEPreset = makeGraphQLSSEPreset();

export default GraphQLSSEPreset;
