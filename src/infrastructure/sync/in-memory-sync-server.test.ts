import { describeSyncTransportContract } from '@/testing/contracts/sync-transport-contract';

import { InMemorySyncServer } from './in-memory-sync-server';

describeSyncTransportContract('InMemorySyncServer', async () => {
  const transport = new InMemorySyncServer();
  return {
    transport,
    fail: (code) => {
      transport.failure = code;
    },
  };
});
