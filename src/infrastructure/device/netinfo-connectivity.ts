import NetInfo from '@react-native-community/netinfo';

import type { Connectivity, Query } from '@/domain/ports';

/** Online when iOS reports a connection that reaches the internet (unknown counts as online). */
export class NetInfoConnectivity implements Connectivity {
  private readonly query: Query<boolean> = {
    get: async () => toOnline(await NetInfo.fetch()),
    observe: (listener) => NetInfo.addEventListener((state) => listener(toOnline(state))),
  };

  online(): Query<boolean> {
    return this.query;
  }
}

const toOnline = (state: { isConnected: boolean | null; isInternetReachable: boolean | null }) =>
  state.isConnected !== false && state.isInternetReachable !== false;
