/**
 * Loaded into the Next.js server process with `node --import` so that every
 * Dropbox call is answered by the in-memory service. All other network traffic
 * is passed through untouched.
 */

import { createFakeDropbox } from "../fake-dropbox.mjs";

const ROOT = "/ARKANA_CHILDHOOD_ARCHIVE";

const jpeg = (seed) =>
  Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
    Buffer.from(seed.repeat(8), "utf8"),
  ]);

const mp4 = Buffer.concat([
  Buffer.from([0x00, 0x00, 0x00, 0x18]),
  Buffer.from("ftypisom", "latin1"),
  Buffer.from("e2e-video-payload", "utf8"),
]);

const m4a = Buffer.concat([Buffer.from("ID3\u0004", "latin1"), Buffer.from("e2e-audio-payload", "utf8")]);

const fake = createFakeDropbox();

fake.addFile(`${ROOT}/02_PHOTOGRAPHS/2024-05-02-first-smile.jpg`, jpeg("smile"), "2024-05-02T09:15:00Z");
fake.addFile(`${ROOT}/02_PHOTOGRAPHS/2024-06-11-the-garden.jpg`, jpeg("garden"), "2024-06-11T16:30:00Z");
fake.addFile(`${ROOT}/03_VIDEO/2024-07-04-first-steps.mp4`, mp4, "2024-07-04T10:00:00Z");
fake.addFile(`${ROOT}/04_AUDIO/2024-08-19-her-laugh.m4a`, m4a, "2024-08-19T18:05:00Z");
fake.addFile(`${ROOT}/08_LETTERS/2024-09-01-to-arkana.txt`, Buffer.from("A letter kept for later."), "2024-09-01T00:00:00Z");

const realFetch = globalThis.fetch;

globalThis.fetch = (input, init) => {
  const url = typeof input === "string" ? input : input?.url ?? String(input);
  if (url.includes("dropboxapi.com")) return fake.fetch(input, init);
  return realFetch(input, init);
};

console.log("[e2e] in-memory Dropbox installed with", fake.listPaths().length, "seed files");
