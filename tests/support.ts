import { createFakeDropbox, type FakeDropbox } from "./fake-dropbox.mjs";
import { resetDropboxClient } from "@/lib/dropbox";

const ENV_KEYS = [
  "DROPBOX_APP_KEY",
  "DROPBOX_APP_SECRET",
  "DROPBOX_REFRESH_TOKEN",
  "DROPBOX_ARCHIVE_ROOT",
  "ARKANA_BIRTH_DATE",
] as const;

export type FakeDropboxHarness = {
  fake: FakeDropbox;
  start: () => void;
  stop: () => void;
};

/** Points the real Dropbox SDK at the in-memory service for one test. */
export function createFakeDropboxHarness(overrides: { birthDate?: string } = {}): FakeDropboxHarness {
  const fake = createFakeDropbox();
  let restore: (() => void) | null = null;

  return {
    fake,
    start() {
      process.env.DROPBOX_APP_KEY = "test-key";
      process.env.DROPBOX_APP_SECRET = "test-secret";
      process.env.DROPBOX_REFRESH_TOKEN = "test-refresh";
      process.env.DROPBOX_ARCHIVE_ROOT = "/ARKANA_CHILDHOOD_ARCHIVE";
      if (overrides.birthDate) process.env.ARKANA_BIRTH_DATE = overrides.birthDate;
      fake.reset();
      restore = fake.install();
      resetDropboxClient();
    },
    stop() {
      restore?.();
      restore = null;
      resetDropboxClient();
      for (const key of ENV_KEYS) delete process.env[key];
    },
  };
}

export const ROOT = "/ARKANA_CHILDHOOD_ARCHIVE";

export const sampleJpeg = () => Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);

export function streamOf(buffer: Buffer, chunkSize = 1024 * 1024): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (let offset = 0; offset < buffer.length; offset += chunkSize) {
        controller.enqueue(new Uint8Array(buffer.subarray(offset, offset + chunkSize)));
      }
      controller.close();
    },
  });
}
