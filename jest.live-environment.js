// The live Supabase tests (`pnpm test:supabase`) need real HTTP. Expo's Jest setup replaces
// `fetch` with a stub of the native module, so this environment keeps Node's own `fetch` as
// `__nodeFetch` before that setup runs. Opted into per file with `@jest-environment`.
const ReactNativeEnvironment = require('jest-expo/src/preset/nativeEnvironment');

class LiveEnvironment extends ReactNativeEnvironment {
  constructor(config, context) {
    super(config, context);
    this.global.__nodeFetch = fetch;
  }
}

module.exports = LiveEnvironment;
module.exports.TestEnvironment = LiveEnvironment;
