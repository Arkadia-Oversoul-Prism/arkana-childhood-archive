/**
 * An in-memory stand-in for the Dropbox HTTP API.
 *
 * It speaks the real wire format (JSON bodies for RPC endpoints, the
 * Dropbox-API-Arg header for content endpoints, DropboxResponseError bodies for
 * failures) so the official SDK and our boundary code run unmodified. Only the
 * remote service is simulated; no production code is bypassed.
 */

import { Buffer } from "node:buffer";

const FOLDER_NAMES = [
  "02_PHOTOGRAPHS",
  "03_VIDEO",
  "04_AUDIO",
  "05_DAILY_MEMORIES",
  "06_MILESTONES",
  "07_FAMILY",
  "08_LETTERS",
  "09_ARKANA_CONTRIBUTIONS",
  "10_MEMORY_INDEX",
];

function lower(path) {
  const trimmed = path.replace(/\/+$/, "");
  return (trimmed || "/").toLowerCase();
}

function parentOf(path) {
  const index = path.lastIndexOf("/");
  return index <= 0 ? "/" : path.slice(0, index);
}

function uniqueName(path) {
  const slash = path.lastIndexOf("/");
  const directory = path.slice(0, slash);
  const name = path.slice(slash + 1);
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : "";
  for (let index = 1; index < 1000; index += 1) {
    const candidate = `${directory}/${base} (${index})${extension}`;
    if (!candidate) continue;
    return candidate;
  }
  return `${directory}/${base}-copy${extension}`;
}

export function createFakeDropbox(options = {}) {
  const root = (options.root ?? "/ARKANA_CHILDHOOD_ARCHIVE").replace(/\/+$/, "");
  const credentials = options.credentials ?? {
    clientId: "test-key",
    clientSecret: "test-secret",
    refreshToken: "test-refresh",
  };
  const pageSize = options.pageSize ?? 2;

  const nodes = new Map();
  const sessions = new Map();
  const calls = [];
  let revCounter = 0;
  let sessionCounter = 0;
  let credentialsValid = true;
  let forceAuthFailure = false;

  function nextRev() {
    revCounter += 1;
    return `rev${revCounter.toString(16).padStart(4, "0")}`;
  }

  function addFolder(displayPath) {
    const node = {
      name: displayPath.split("/").pop(),
      display: displayPath,
      isFile: false,
      modified: "2024-01-01T00:00:00Z",
      rev: nextRev(),
      id: `id:${lower(displayPath)}`,
    };
    nodes.set(lower(displayPath), node);
    return node;
  }

  function addFile(displayPath, content = Buffer.from("seed"), modified = "2024-01-01T00:00:00Z") {
    const node = {
      name: displayPath.split("/").pop(),
      display: displayPath,
      isFile: true,
      content: Buffer.from(content),
      modified,
      rev: nextRev(),
      id: `id:${lower(displayPath)}`,
    };
    nodes.set(lower(displayPath), node);
    return node;
  }

  function reset() {
    nodes.clear();
    sessions.clear();
    calls.length = 0;
    revCounter = 0;
    sessionCounter = 0;
    credentialsValid = true;
    forceAuthFailure = false;
    addFolder(root);
    for (const name of FOLDER_NAMES) addFolder(`${root}/${name}`);
  }

  reset();

  function entryFor(node) {
    if (node.isFile) {
      return {
        ".tag": "file",
        name: node.name,
        path_lower: node.display.toLowerCase(),
        path_display: node.display,
        id: node.id,
        rev: node.rev,
        size: node.content.length,
        server_modified: node.modified,
        client_modified: node.modified,
      };
    }
    return {
      ".tag": "folder",
      name: node.name,
      path_lower: node.display.toLowerCase(),
      path_display: node.display,
      id: node.id,
    };
  }

  function json(status, body) {
    return new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });
  }

  function notFound(summary = "path/not_found/..") {
    return json(409, {
      error_summary: summary,
      error: { ".tag": "path", path: { ".tag": "not_found" } },
    });
  }

  function conflict(summary = "path/conflict/file/..") {
    return json(409, {
      error_summary: summary,
      error: { ".tag": "path", path: { ".tag": "conflict", conflict: { ".tag": "file" } } },
    });
  }

  function encodeCursor(path, offset) {
    return Buffer.from(`${path}|${offset}`).toString("base64url");
  }

  function decodeCursor(cursor) {
    const [path, offset] = Buffer.from(cursor, "base64url").toString("utf8").split("|");
    return { path, offset: Number(offset) };
  }

  function headerValue(headers, name) {
    if (!headers) return null;
    if (typeof headers.get === "function") return headers.get(name);
    for (const [key, value] of Object.entries(headers)) {
      if (key.toLowerCase() === name.toLowerCase()) return value;
    }
    return null;
  }

  function storeUpload(displayPath, content, mode, autorename) {
    let target = displayPath;
    const existing = nodes.get(lower(target));
    const tag = mode?.[".tag"] ?? "add";

    if (tag === "add") {
      if (existing) {
        if (!autorename) return conflict();
        target = uniqueName(target);
      }
    } else if (tag === "update") {
      if (!existing || existing.rev !== mode.update) return conflict();
    }

    const node = {
      name: target.split("/").pop(),
      display: target,
      isFile: true,
      content: Buffer.from(content),
      modified: new Date().toISOString(),
      rev: nextRev(),
      id: `id:${lower(target)}`,
    };
    nodes.set(lower(target), node);
    return json(200, entryFor(node));
  }

  async function fetchImpl(input, init = {}) {
    const url = new URL(typeof input === "string" ? input : input.url ?? String(input));
    const pathname = url.pathname;
    const method = pathname.replace(/^\/2\//, "").replace(/^\//, "");
    const apiArg = headerValue(init.headers, "Dropbox-API-Arg");
    const args =
      pathname === "/oauth2/token"
        ? {}
        : apiArg
          ? JSON.parse(apiArg)
          : init.body && typeof init.body === "string"
            ? JSON.parse(init.body)
            : {};
    const body = init.body && typeof init.body !== "string" ? Buffer.from(init.body) : null;

    calls.push({
      method: method || pathname,
      path: args.path ?? args.commit?.path ?? null,
      contentType: headerValue(init.headers, "content-type"),
    });

    if (pathname === "/oauth2/token") {
      const payload =
        typeof init.body === "string"
          ? Object.fromEntries(new URLSearchParams(init.body).entries())
          : {};
      if (
        !credentialsValid ||
        forceAuthFailure ||
        headerValue(init.headers, "content-type") !== "application/x-www-form-urlencoded" ||
        payload.grant_type !== "refresh_token" ||
        payload.client_id !== credentials.clientId ||
        payload.refresh_token !== credentials.refreshToken ||
        payload.client_secret !== credentials.clientSecret
      ) {
        return json(400, { error: "invalid_grant", error_description: "Refresh token is invalid." });
      }
      return json(200, { access_token: "fake-access-token", token_type: "bearer", expires_in: 14400 });
    }

    if (forceAuthFailure) return json(401, { error_summary: "invalid_access_token/.." });

    switch (method) {
      case "files/list_folder": {
        const key = lower(args.path || "");
        const node = nodes.get(key);
        if (!node || node.isFile) return notFound();
        const children = [...nodes.values()]
          .filter((candidate) => lower(parentOf(candidate.display)) === key)
          .sort((a, b) => a.name.localeCompare(b.name));
        const page = children.slice(0, pageSize);
        return json(200, {
          entries: page.map(entryFor),
          cursor: encodeCursor(key, page.length),
          has_more: children.length > pageSize,
        });
      }

      case "files/list_folder/continue": {
        const { path, offset } = decodeCursor(args.cursor);
        const children = [...nodes.values()]
          .filter((candidate) => lower(parentOf(candidate.display)) === path)
          .sort((a, b) => a.name.localeCompare(b.name));
        const page = children.slice(offset, offset + pageSize);
        return json(200, {
          entries: page.map(entryFor),
          cursor: encodeCursor(path, offset + page.length),
          has_more: children.length > offset + page.length,
        });
      }

      case "files/get_metadata": {
        const node = nodes.get(lower(args.path));
        if (!node) return notFound();
        return json(200, entryFor(node));
      }

      case "files/get_temporary_link": {
        const node = nodes.get(lower(args.path));
        if (!node || !node.isFile) return notFound();
        return json(200, {
          metadata: entryFor(node),
          link: `https://fake.dropbox.test/tmp/${encodeURIComponent(node.display)}?token=${node.rev}`,
        });
      }

      case "files/upload":
        return storeUpload(args.path, body ?? Buffer.alloc(0), args.mode, args.autorename);

      case "files/upload_session/start": {
        sessionCounter += 1;
        const id = `sess_${sessionCounter}`;
        sessions.set(id, { chunks: [body ?? Buffer.alloc(0)], offset: body?.length ?? 0 });
        return json(200, { session_id: id });
      }

      case "files/upload_session/append_v2": {
        const session = sessions.get(args.cursor?.session_id);
        if (!session) return json(404, { error_summary: "upload_session/not_found/.." });
        if (args.cursor.offset !== session.offset) {
          return json(400, { error_summary: "incorrect_offset/.." });
        }
        session.chunks.push(body ?? Buffer.alloc(0));
        session.offset += body?.length ?? 0;
        return json(200, {});
      }

      case "files/upload_session/finish": {
        const session = sessions.get(args.cursor?.session_id);
        if (!session) return json(404, { error_summary: "upload_session/not_found/.." });
        if (args.cursor.offset !== session.offset) {
          return json(400, { error_summary: "incorrect_offset/.." });
        }
        const content = Buffer.concat([...session.chunks, body ?? Buffer.alloc(0)]);
        sessions.delete(args.cursor.session_id);
        return storeUpload(args.commit.path, content, args.commit.mode, args.commit.autorename);
      }

      case "files/get_thumbnail_v2": {
        const resourcePath = args.resource?.path ?? args.path;
        const node = nodes.get(lower(resourcePath ?? ""));
        if (!node || !node.isFile) return notFound();
        const content = node.content ?? Buffer.alloc(0);
        const isJpeg = content.length > 3 && content[0] === 0xff && content[1] === 0xd8;
        const thumbnail = isJpeg
          ? content
          : Buffer.concat([
              Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
              Buffer.from(`thumbnail:${node.name}`, "utf8"),
              Buffer.from([0xff, 0xd9]),
            ]);
        return new Response(thumbnail, {
          status: 200,
          headers: {
            "content-type": "image/jpeg",
            "dropbox-api-result": JSON.stringify({ metadata: entryFor(node) }),
          },
        });
      }

      case "files/download": {
        const node = nodes.get(lower(args.path));
        if (!node || !node.isFile) return notFound();
        return new Response(node.content, {
          status: 200,
          headers: {
            "content-type": "application/octet-stream",
            "dropbox-api-result": JSON.stringify(entryFor(node)),
          },
        });
      }

      default:
        return json(404, { error_summary: `unknown_endpoint/${method}` });
    }
  }

  return {
    root,
    fetch: fetchImpl,
    calls,
    nodes,
    addFolder,
    addFile,
    reset,
    setCredentialsValid(value) {
      credentialsValid = value;
    },
    forceAuthFailure(value) {
      forceAuthFailure = value;
    },
    file(path) {
      return nodes.get(lower(path)) ?? null;
    },
    listPaths() {
      return [...nodes.values()].filter((node) => node.isFile).map((node) => node.display).sort();
    },
    install() {
      const previous = globalThis.fetch;
      globalThis.fetch = fetchImpl;
      return () => {
        globalThis.fetch = previous;
      };
    },
  };
}
