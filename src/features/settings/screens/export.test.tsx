import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { FakeDeviceAuth } from '@/testing/fakes/fake-device-auth';
import { FakeFileExporter } from '@/testing/fakes/fake-file-exporter';
import { ACCOUNTS, CATEGORIES, mxn } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { ExportScreen } from './export-screen';

// SwiftUI pickers need the native runtime.
jest.mock('@expo/ui/swift-ui', () => ({ Host: () => null, DatePicker: () => null }));
jest.mock('@expo/ui/swift-ui/modifiers', () => new Proxy({}, { get: () => () => ({}) }));

const METRICS = {
  frame: { x: 0, y: 0, width: 430, height: 932 },
  insets: { top: 54, left: 0, right: 0, bottom: 34 },
};
const TODAY = localDate('2026-10-21');

async function show(services: Services, ui: ReactElement) {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ServicesProvider services={services}>
        <ToastProvider>{ui}</ToastProvider>
      </ServicesProvider>
    </SafeAreaProvider>,
  );
  return userEvent.setup();
}

async function withEntries(deviceAuth = new FakeDeviceAuth(), files = new FakeFileExporter()) {
  const services = await createTestServices({
    calendar: new FakeCalendar(TODAY),
    deviceAuth,
    files,
  });
  await services.recordEntry({
    kind: 'expense',
    accountId: ACCOUNTS.bbva,
    categoryId: CATEGORIES.food,
    amount: mxn(250),
    day: localDate('2026-10-05'),
    description: 'Tacos',
  });
  return services;
}

test('Flow 9 I: CSV all time previews the file; Export asks Face ID and shares it', async () => {
  const deviceAuth = new FakeDeviceAuth();
  const files = new FakeFileExporter();
  const services = await withEntries(deviceAuth, files);
  const user = await show(services, <ExportScreen />);
  expect(await screen.findByTestId('export-preview')).toHaveTextContent(
    /runa-2026-10-21\.csv.*1 entry · 1 account · MXN/,
  );
  expect(screen.getByTestId('export-all')).toHaveTextContent(/Since Oct 2026/);
  await user.press(screen.getByTestId('export-button'));
  await waitFor(() => expect(files.shared).toHaveLength(1));
  expect(deviceAuth.prompts).toBe(1);
  expect(files.shared[0]?.content).toContain('Date,Type,Status,Account');
  expect(files.shared[0]?.content).toContain('2026-10-05,Expense,Cleared,BBVA Débito');
});

test('JSON: everything; Custom is CSV only', async () => {
  const files = new FakeFileExporter();
  const services = await withEntries(undefined, files);
  const user = await show(services, <ExportScreen />);
  await user.press(await screen.findByTestId('export-json'));
  expect(await screen.findByTestId('export-preview')).toHaveTextContent(
    /runa-2026-10-21\.json.*Accounts, categories, 1 entry, schedules, rates/,
  );
  expect(screen.getByTestId('export-custom')).toBeDisabled();
  await user.press(screen.getByTestId('export-button'));
  await waitFor(() => expect(files.shared[0]?.mimeType).toBe('application/json'));
});
