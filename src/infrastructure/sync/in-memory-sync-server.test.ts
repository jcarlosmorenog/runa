import { describeDeviceDirectoryContract } from '@/testing/contracts/device-directory-contract';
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

describeDeviceDirectoryContract('InMemorySyncServer', async () => {
  const devices = new InMemorySyncServer();
  return {
    devices,
    fail: (code) => {
      devices.failure = code;
    },
  };
});
