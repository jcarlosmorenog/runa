import { type ReactNode, createContext, use } from 'react';

import type { Services } from './services';

const ServicesContext = createContext<Services | null>(null);

/** Features reach ports and use cases only through this hook. */
export function useServices(): Services {
  const services = use(ServicesContext);
  if (!services) throw new Error('useServices must be used inside <ServicesProvider>');
  return services;
}

/** App root passes createAppServices(); tests pass services bound to a test database. */
export function ServicesProvider({
  services,
  children,
}: {
  services: Services;
  children: ReactNode;
}) {
  return <ServicesContext value={services}>{children}</ServicesContext>;
}
