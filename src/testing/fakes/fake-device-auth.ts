import type { DeviceAuth, DeviceAuthKind, DeviceAuthResult } from '@/domain/ports';

/** Answers every prompt with `next` (success by default) and counts the prompts. */
export class FakeDeviceAuth implements DeviceAuth {
  prompts = 0;

  constructor(
    public deviceKind: DeviceAuthKind = 'face_id',
    public next: DeviceAuthResult = 'success',
  ) {}

  async kind(): Promise<DeviceAuthKind> {
    return this.deviceKind;
  }

  async authenticate(): Promise<DeviceAuthResult> {
    this.prompts += 1;
    return this.next;
  }
}
