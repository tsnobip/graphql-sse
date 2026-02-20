'use strict';

const { extendSchema } = require('postgraphile/utils');
const { context, listen } = require('postgraphile/grafast');

function createStatusPubsub(intervalMs = 1_000) {
  return {
    subscribe(topic) {
      if (topic !== 'status') {
        return (async function* () {})();
      }
      return (async function* () {
        while (true) {
          await new Promise((resolve) => setTimeout(resolve, intervalMs));
          yield 'ok';
        }
      })();
    },
  };
}

function createStatusSubscriptionPlugin() {
  return extendSchema(() => ({
    typeDefs: /* GraphQL */ `
      extend type Subscription {
        status: String!
      }
    `,
    objects: {
      Subscription: {
        plans: {
          status: {
            subscribePlan() {
              const $statusPubsub = context().get('statusPubsub');
              return listen($statusPubsub, 'status', ($item) => $item);
            },
            plan($event) {
              return $event;
            },
          },
        },
      },
    },
  }));
}

module.exports = {
  createStatusPubsub,
  createStatusSubscriptionPlugin,
};
