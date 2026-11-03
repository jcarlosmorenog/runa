// Safe for features and tests: no native adapters here (those live in app-services.ts).
export {
  type Backend,
  type BackendKind,
  type Repositories,
  type Services,
  bindServices,
} from './services';
export { ServicesProvider, useServices } from './services-provider';
export { useDeviceAuthKind } from './use-device-auth-kind';
