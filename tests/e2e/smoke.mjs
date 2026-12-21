/**
 * End-to-end smoke test against a running production build.
 *
 *   NODE_OPTIONS="--import ./tests/e2e/preload.mjs" PORT=3100 npm run start
 *   BASE_URL=http://127.0.0.1:3100 node tests/e2e/smoke.mjs
 *
 * The Dropbox API is served in memory by the preload; everything else is the
 * real Next.js server, real HTTP, real cookies.
 */

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3100";
const PASSWORD = process.env.E2E_PASSWORD ?? "e2e-family-phrase-9271";
const SECRET = process.env.E2E_SESSION_SECRET ?? "e2e-session-secret-0123456789abcdef0123456789";
const ROOT = "/ARKANA_CHILDHOOD_ARCHIVE";
const PHOTO = `${ROOT}/02_PHOTOGRAPHS/2024-05-02-first-smile.jpg`;

let cookie = "";
const bodies = [];
const results = [];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function call(path, { method = "GET", body, headers = {}, sendCookie = true, raw = false } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(raw ? {} : body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(sendCookie && cookie ? { Cookie: cookie } : {}),
      ...headers,
    },
    body: raw ? body : body !== undefined ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  const text = await response.text();
  bodies.push(text);
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: response.status, headers: response.headers, text, json };
}

async function check(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`PASS  ${name}`);
  } catch (error) {
    results.push({ name, ok: false, error: error.message });
    console.log(`FAIL  ${name}`);
    console.log(`      ${error.message}`);
  }
}

async function main() {
  await check("health reports ok without leaking credentials", async () => {
    const { status, json, text } = await call("/api/health");
    assert(status === 200, `expected 200, got ${status}`);
    assert(json?.status === "ok", `expected status ok, got ${JSON.stringify(json)}`);
    assert(json?.dropbox?.configured === true, "dropbox should be configured");
    assert(json?.dropbox?.authenticated === true, "dropbox should be authenticated");
    assert(json?.dropbox?.archiveRootReachable === true, "archive root should be reachable");
    for (const forbidden of [PASSWORD, SECRET, "test-secret", "test-refresh", "fake-access-token"]) {
      assert(!text.includes(forbidden), "health response leaked a credential");
    }
  });

  await check("unauthenticated visitors see the login gate", async () => {
    const { status, text } = await call("/");
    assert(status === 200, `expected 200, got ${status}`);
    assert(text.includes("Family access phrase"), "login form missing");
    assert(!text.includes("Memory gallery"), "archive rendered without a session");
  });

  await check("private APIs reject unauthenticated requests", async () => {
    for (const path of ["/api/media", "/api/memories", "/api/timeline", "/api/folders?key=letters"]) {
      const { status } = await call(path);
      assert(status === 401, `${path} returned ${status}, expected 401`);
    }
    const link = await call("/api/media/link", { method: "POST", body: { paths: [PHOTO] } });
    assert(link.status === 401, `media/link returned ${link.status}, expected 401`);
  });

  await check("a wrong phrase is rejected", async () => {
    const { status } = await call("/api/auth/login", { method: "POST", body: { password: "not-the-phrase" } });
    assert(status === 401, `expected 401, got ${status}`);
  });

  await check("the family phrase signs an HTTP-only session cookie", async () => {
    const response = await fetch(`${BASE}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: PASSWORD }),
    });
    assert(response.status === 200, `expected 200, got ${response.status}`);
    const setCookies = response.headers.getSetCookie();
    assert(setCookies.length === 1, `expected one cookie, got ${setCookies.length}`);
    const value = setCookies[0];
    cookie = value.split(";")[0];
    bodies.push(await response.text());
    assert(/HttpOnly/i.test(value), "cookie is not HttpOnly");
    assert(/SameSite=(Strict|Lax)/i.test(value), "cookie is not SameSite=Strict or Lax");
    assert(/Path=\//.test(value), "cookie path is not /");
    assert(/Secure/i.test(value), "cookie is not Secure in production");
  });

  await check("the archive renders for a signed-in family member", async () => {
    const { status, text } = await call("/");
    assert(status === 200, `expected 200, got ${status}`);
    assert(text.includes("Her story"), "hero copy missing");
    assert(text.includes("Memory gallery"), "gallery shell missing");
    assert(!text.includes(PASSWORD), "page leaked the family phrase");
  });

  await check("session endpoint confirms the session", async () => {
    const { status, json } = await call("/api/auth/session");
    assert(status === 200, `expected 200, got ${status}`);
    assert(json?.authenticated === true, "session not authenticated");
  });

  await check("existing photographs and videos appear in the gallery", async () => {
    const { status, json } = await call("/api/media");
    assert(status === 200, `expected 200, got ${status}`);
    assert(json.items.length === 8, `expected 8 items, got ${json.items.length}`);
    assert(json.counts.image === 6, `expected 6 images, got ${json.counts.image}`);
    assert(json.counts.video === 1, `expected 1 video, got ${json.counts.video}`);
    assert(json.counts.audio === 1, `expected 1 audio, got ${json.counts.audio}`);
    const names = json.items.map((item) => item.name);
    assert(names.includes("2024-05-02-first-smile.jpg"), "seeded photograph missing");
    assert(names.includes("2024-07-04-first-steps.mp4"), "seeded video missing");
  });

  await check("Dropbox-generated thumbnails are served privately", async () => {
    const response = await fetch(
      `${BASE}/api/media/thumbnail?path=${encodeURIComponent(PHOTO)}&size=w256h256`,
      { headers: cookie ? { Cookie: cookie } : {} },
    );
    assert(response.status === 200, `expected 200, got ${response.status}`);
    assert((response.headers.get("content-type") ?? "").startsWith("image/jpeg"), "thumbnail is not a JPEG");
    const bytes = Buffer.from(await response.arrayBuffer());
    assert(bytes[0] === 0xff && bytes[1] === 0xd8, "thumbnail bytes are not an image");

    const recordFolder = await call(
      `/api/media/thumbnail?path=${encodeURIComponent(`${ROOT}/05_DAILY_MEMORIES/x.jpg`)}`,
    );
    assert(recordFolder.status === 404, `expected 404 for a record folder, got ${recordFolder.status}`);
  });

  await check("the redesigned archive pages render for the family", async () => {
    const pages = [
      ["/gallery", "Memory gallery"],
      ["/films", "Sounds"],
      ["/timeline", "Growing up"],
      ["/milestones", "First steps"],
      ["/family", "Mama"],
      ["/letters", "For your eighteenth birthday"],
      ["/archive", "Archive health"],
      ["/upload", "Bring a memory in"],
    ];
    for (const [path, marker] of pages) {
      const { status, text } = await call(path);
      assert(status === 200, `${path} returned ${status}, expected 200`);
      assert(text.includes(marker), `${path} did not include “${marker}”`);
      assert(!text.includes("Family access phrase"), `${path} rendered the login gate for a signed-in session`);
    }
    const memories = await call("/memories");
    assert(memories.status === 200, `/memories returned ${memories.status}, expected 200`);
    assert(!memories.text.includes("Family access phrase"), "/memories rendered the login gate");
  });

  await check("the thumbnail endpoint refuses an unauthenticated caller", async () => {
    const response = await fetch(`${BASE}/api/media/thumbnail?path=${encodeURIComponent(PHOTO)}`);
    assert(response.status === 401, `expected 401, got ${response.status}`);
  });

  await check("temporary viewing links are minted server-side", async () => {
    const { status, json } = await call("/api/media/link", { method: "POST", body: { paths: [PHOTO] } });
    assert(status === 200, `expected 200, got ${status}`);
    assert(typeof json.links[PHOTO] === "string", "no link returned");
    assert(json.links[PHOTO].startsWith("https://"), "link is not absolute");
  });

  await check("link requests cannot escape the approved folders", async () => {
    const { status, json } = await call("/api/media/link", {
      method: "POST",
      body: { paths: ["/etc/passwd.jpg", `${ROOT}/05_DAILY_MEMORIES/x.jpg`, PHOTO] },
    });
    assert(status === 200, `expected 200, got ${status}`);
    assert(!json.links["/etc/passwd.jpg"], "minted a link outside the archive");
    assert(!json.links[`${ROOT}/05_DAILY_MEMORIES/x.jpg`], "minted a link for a record folder");
    assert(typeof json.links[PHOTO] === "string", "the approved path should still receive a link");
  });

  await check("media detail returns metadata", async () => {
    const { status, json } = await call(`/api/media/item?path=${encodeURIComponent(PHOTO)}`);
    assert(status === 200, `expected 200, got ${status}`);
    assert(json.path.toLowerCase() === PHOTO.toLowerCase(), `wrong path ${json.path}`);
    assert(typeof json.url === "string" && json.url.startsWith("https://"), "no detail link");
  });

  await check("the archive folder listing reads Dropbox", async () => {
    const { status, json } = await call("/api/folders?key=letters");
    assert(status === 200, `expected 200, got ${status}`);
    assert(json.entries.some((entry) => entry.name === "2024-09-01-to-arkana.txt"), "letter not listed");
  });

  await check("a new photograph uploads into the correct folder", async () => {
    const bytes = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]),
      Buffer.from("e2e-upload-payload"),
    ]);
    const { status, json } = await call(`/api/upload?folder=photographs&name=e2e-new-photo.jpg`, {
      method: "POST",
      body: bytes,
      raw: true,
      headers: { "Content-Type": "image/jpeg" },
    });
    assert(status === 201, `expected 201, got ${status}: ${JSON.stringify(json)}`);
    assert(json.item?.name === "e2e-new-photo.jpg", "upload returned the wrong name");
    assert(
      json.item?.pathDisplay === `${ROOT}/02_PHOTOGRAPHS/e2e-new-photo.jpg`,
      `wrong display path ${json.item?.pathDisplay}`,
    );
    assert(json.item?.path === `${ROOT}/02_PHOTOGRAPHS/e2e-new-photo.jpg`.toLowerCase(), "wrong canonical path");

    const listing = await call("/api/media");
    assert(listing.json.items.length === 9, `expected 9 items after upload, got ${listing.json.items.length}`);
  });

  await check("uploads are validated by folder and extension", async () => {
    const executable = await call("/api/upload?folder=photographs&name=payload.exe", {
      method: "POST",
      body: Buffer.from("MZ"),
      raw: true,
    });
    assert(executable.status === 415, `expected 415 for .exe, got ${executable.status}`);

    const mismatched = await call("/api/upload?folder=photographs&name=song.mp3", {
      method: "POST",
      body: Buffer.from("ID3\u0004", "latin1"),
      raw: true,
    });
    assert(mismatched.status === 415, `expected 415 for audio in photographs, got ${mismatched.status}`);

    const badFolder = await call("/api/upload?folder=05_DAILY_MEMORIES&name=x.jpg", {
      method: "POST",
      body: Buffer.from([0xff, 0xd8, 0xff]),
      raw: true,
    });
    assert(badFolder.status === 400, `expected 400 for a record folder, got ${badFolder.status}`);
  });

  let memoryId = null;

  await check("a memory record can be created", async () => {
    const { status, json } = await call("/api/memories", {
      method: "POST",
      body: {
        title: "The first smile",
        date: "2024-03-20",
        category: "milestone",
        narrative: "She smiled at the curtain moving in the afternoon light.",
        mediaPaths: [PHOTO],
        tags: ["smile", "afternoon"],
        contributor: "Mama",
        milestone: { stage: "First smile", label: "Afternoon light" },
      },
    });
    assert(status === 201, `expected 201, got ${status}: ${JSON.stringify(json)}`);
    assert(json.record?.id?.startsWith("mem_"), "record id missing");
    memoryId = json.record.id;
  });

  await check("the record can be retrieved", async () => {
    const { status, json } = await call("/api/memories");
    assert(status === 200, `expected 200, got ${status}`);
    const found = json.records.find((record) => record.id === memoryId);
    assert(found, "created record not listed");
    assert(found.mediaPaths[0] === PHOTO, "evidence path lost");
  });

  await check("the record can be edited", async () => {
    const { status, json } = await call(`/api/memories/${memoryId}`, {
      method: "PATCH",
      body: { title: "The first smile, remembered" },
    });
    assert(status === 200, `expected 200, got ${status}: ${JSON.stringify(json)}`);
    assert(json.record.title === "The first smile, remembered", "title not updated");
    assert(json.record.category === "milestone", "category should not change");
  });

  await check("the timeline links the entry to its evidence with an age", async () => {
    const { status, json } = await call("/api/timeline");
    assert(status === 200, `expected 200, got ${status}`);
    assert(json.birthDate === "2023-01-15", `unexpected birth date ${json.birthDate}`);
    const entry = json.entries.find((item) => item.id === memoryId);
    assert(entry, "record missing from the timeline");
    assert(entry.ageLabel === "1 year, 2 months", `unexpected age ${entry.ageLabel}`);
    assert(entry.mediaPaths.includes(PHOTO), "timeline entry lost its evidence");
    assert(entry.dateApproximate === false, "date should not be approximate");
  });

  await check("API responses are not cacheable", async () => {
    const { headers } = await call("/api/media");
    assert(/no-store/.test(headers.get("cache-control") ?? ""), "missing no-store");
    assert(headers.get("vary")?.toLowerCase().includes("cookie"), "missing Vary: Cookie");
  });

  await check("no response body contained a credential", async () => {
    const haystack = bodies.join("\n");
    for (const forbidden of [PASSWORD, SECRET, "test-secret", "test-refresh", "fake-access-token"]) {
      assert(!haystack.includes(forbidden), `a response leaked ${forbidden.slice(0, 6)}…`);
    }
  });

  await check("logout clears the session", async () => {
    const { status, headers } = await call("/api/auth/logout", { method: "POST" });
    assert(status === 200, `expected 200, got ${status}`);
    const cleared = headers.getSetCookie().join(";");
    assert(/Max-Age=0/i.test(cleared), "cookie was not cleared");
    cookie = "";
    const after = await call("/api/media");
    assert(after.status === 401, `expected 401 after logout, got ${after.status}`);
  });

  await check("repeated failures are rate limited", async () => {
    let last = null;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      last = await call("/api/auth/login", { method: "POST", body: { password: `wrong-${attempt}` } });
    }
    assert(last.status === 429, `expected 429 after repeated failures, got ${last.status}`);
    assert(Number(last.headers.get("retry-after")) > 0, "missing Retry-After header");
    const stillBlocked = await call("/api/auth/login", { method: "POST", body: { password: PASSWORD } });
    assert(stillBlocked.status === 429, "correct phrase bypassed the block");
  });

  const failed = results.filter((result) => !result.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length > 0) {
    console.log("Failed:");
    for (const failure of failed) console.log(` - ${failure.name}: ${failure.error}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error("smoke test crashed:", error);
  process.exitCode = 1;
});
