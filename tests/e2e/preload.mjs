/**
 * Loaded into the Next.js server process with `node --import` so that every
 * Dropbox call is answered by the in-memory service. All other network traffic
 * is passed through untouched.
 */

import { createFakeDropbox } from "../fake-dropbox.mjs";

const ROOT = "/ARKANA_CHILDHOOD_ARCHIVE";

const IMAGES = {
  "smile":
    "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",
  "garden":
    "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",
  "amma":
    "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",
  "drawing":
    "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",
  "evening":
    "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",
  "first-smile":
    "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",
};

const jpeg = (name) => Buffer.from(IMAGES[name], "base64");

const mp4 = Buffer.concat([
  Buffer.from([0x00, 0x00, 0x00, 0x18]),
  Buffer.from("ftypisom", "latin1"),
  Buffer.from("e2e-video-payload", "utf8"),
]);

const m4a = Buffer.concat([Buffer.from("ID3\u0004", "latin1"), Buffer.from("e2e-audio-payload", "utf8")]);

const fake = createFakeDropbox();

const PHOTO = `${ROOT}/02_PHOTOGRAPHS/2024-05-02-first-smile.jpg`;
const GARDEN = `${ROOT}/02_PHOTOGRAPHS/2024-06-11-the-garden.jpg`;
const AMMA = `${ROOT}/02_PHOTOGRAPHS/2023-12-25-amma-visit.jpg`;
const SMILE = `${ROOT}/02_PHOTOGRAPHS/2024-03-20-first-smile.jpg`;
const DRAWING = `${ROOT}/02_PHOTOGRAPHS/2024-10-12-first-drawing.jpg`;
const EVENING = `${ROOT}/02_PHOTOGRAPHS/2024-08-19-evening-light.jpg`;
const VIDEO = `${ROOT}/03_VIDEO/2024-07-04-first-steps.mp4`;
const AUDIO = `${ROOT}/04_AUDIO/2024-08-19-her-laugh.m4a`;

fake.addFile(PHOTO, jpeg("smile"), "2024-05-02T09:15:00Z");
fake.addFile(GARDEN, jpeg("garden"), "2024-06-11T16:30:00Z");
fake.addFile(AMMA, jpeg("amma"), "2023-12-25T11:00:00Z");
fake.addFile(SMILE, jpeg("first-smile"), "2024-03-20T08:20:00Z");
fake.addFile(DRAWING, jpeg("drawing"), "2024-10-12T15:40:00Z");
fake.addFile(EVENING, jpeg("evening"), "2024-08-19T19:10:00Z");
fake.addFile(VIDEO, mp4, "2024-07-04T10:00:00Z");
fake.addFile(AUDIO, m4a, "2024-08-19T18:05:00Z");
fake.addFile(`${ROOT}/08_LETTERS/2024-09-01-to-arkana.txt`, Buffer.from("A letter kept for later."), "2024-09-01T00:00:00Z");
fake.addFile(`${ROOT}/07_FAMILY/2024-01-01-family-notes.txt`, Buffer.from("Who was there, and what they brought."), "2024-01-01T00:00:00Z");

const FOLDERS = {
  memory: "05_DAILY_MEMORIES",
  milestone: "06_MILESTONES",
  family: "07_FAMILY",
  letter: "08_LETTERS",
  contribution: "09_ARKANA_CONTRIBUTIONS",
};

function seedRecord({ id, title, date, category, narrative, contributor, mediaPaths = [], tags = [], milestone = null, dateApproximate = false }) {
  const record = {
    id,
    title,
    date,
    dateApproximate,
    dateUnknown: false,
    category,
    narrative,
    mediaPaths,
    tags,
    contributor,
    createdAt: `${date}T09:00:00.000Z`,
    updatedAt: `${date}T09:00:00.000Z`,
    milestone,
    aiSuggestions: [],
  };
  const folder = FOLDERS[category];
  fake.addFile(`${ROOT}/${folder}/${id}.json`, Buffer.from(JSON.stringify(record, null, 2)), `${date}T12:00:00Z`);
  const markdown = [
    "---",
    `id: "${id}"`,
    `title: ${JSON.stringify(title)}`,
    `date: ${JSON.stringify(date)}`,
    `dateApproximate: ${dateApproximate}`,
    "dateUnknown: false",
    `category: ${JSON.stringify(category)}`,
    `contributor: ${JSON.stringify(contributor)}`,
    `tags: ${JSON.stringify(tags)}`,
    `mediaPaths: ${JSON.stringify(mediaPaths)}`,
    `createdAt: ${JSON.stringify(record.createdAt)}`,
    `updatedAt: ${JSON.stringify(record.updatedAt)}`,
    `milestone: ${JSON.stringify(milestone ? `${milestone.stage} — ${milestone.label}` : null)}`,
    "---",
    "",
    `# ${title}`,
    "",
    narrative,
    "",
  ].join("\n");
  fake.addFile(`${ROOT}/${folder}/${id}.md`, Buffer.from(markdown), `${date}T12:00:00Z`);
}

seedRecord({
  id: "mem_daily000001",
  title: "The afternoon light",
  date: "2024-05-02",
  category: "memory",
  narrative: "She watched the curtain move in the afternoon light and laughed at the dust.",
  contributor: "Mama",
  mediaPaths: [PHOTO],
  tags: ["light", "afternoon"],
});

seedRecord({
  id: "mem_daily000002",
  title: "Bath-time songs",
  date: "2024-06-11",
  category: "memory",
  narrative: "Papa sang the same two lines until she joined in with a sound of her own.",
  contributor: "Papa",
  mediaPaths: [GARDEN],
  tags: ["bath", "songs"],
});

seedRecord({
  id: "mem_milestone01",
  title: "First steps",
  date: "2024-07-04",
  category: "milestone",
  narrative: "Three steps across the rug before she sat down, very pleased with herself.",
  contributor: "Mama",
  mediaPaths: [VIDEO],
  tags: ["walking"],
  milestone: { stage: "First steps", label: "Across the rug" },
});

seedRecord({
  id: "mem_family0001",
  title: "Amma's visit",
  date: "2023-12-25",
  category: "family",
  narrative: "Amma came with a blanket she had made and held her for a long time.",
  contributor: "Amma",
  mediaPaths: [AMMA],
  tags: ["amma", "winter"],
});

seedRecord({
  id: "mem_letter0001",
  title: "For your eighteenth birthday",
  date: "2024-09-01",
  category: "letter",
  narrative: "Dear Arkana, one day you will read this and know how much you were waited for.",
  contributor: "Papa",
  tags: ["letter", "future"],
});

seedRecord({
  id: "mem_contrib001",
  title: "A drawing for the wall",
  date: "2024-10-12",
  category: "contribution",
  narrative: "She made her first mark on paper and asked for it to go on the wall.",
  contributor: "Mama",
  mediaPaths: [DRAWING],
  tags: ["drawing"],
});

const realFetch = globalThis.fetch;

globalThis.fetch = (input, init) => {
  const url = typeof input === "string" ? input : input?.url ?? String(input);
  if (url.includes("dropboxapi.com")) return fake.fetch(input, init);
  return realFetch(input, init);
};

console.log("[e2e] in-memory Dropbox installed with", fake.listPaths().length, "seed files");
