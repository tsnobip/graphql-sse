'use strict';

const { runSseSmokeTest } = require('./sse-smoke/run');

runSseSmokeTest()
  .then(() => {
    process.exit(0);
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
