"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useArchive } from "@/components/archive-context";
import { UploadIcon } from "@/components/icons";
import { UPLOAD_FOLDER_META, formatBytes, type UploadFolderKey } from "@/lib/shared";

type QueueStatus = "waiting" | "uploading" | "done" | "error";

type QueueItem = {
  id: string;
  file: File;
  status: QueueStatus;
  progress: number;
  message?: string;
  storedName?: string;
};

const META = Object.fromEntries(UPLOAD_FOLDER_META.map((entry) => [entry.key, entry])) as Record<
  UploadFolderKey,
  (typeof UPLOAD_FOLDER_META)[number]
>;

function extensionOf(name: string): string {
  const index = name.lastIndexOf(".");
  return index <= 0 ? "" : name.slice(index + 1).toLowerCase();
}

function acceptsFile(folder: UploadFolderKey, file: File): string | null {
  const meta = META[folder];
  const allowed = meta.accept.split(",").map((value) => value.replace(".", "").toLowerCase());
  if (!allowed.includes(extensionOf(file.name))) {
    return `${meta.label} must be one of: ${allowed.join(", ")}.`;
  }
  if (file.size > meta.maxMegabytes * 1024 * 1024) {
    return `That file is larger than the ${meta.maxMegabytes} MB limit.`;
  }
  if (file.size === 0) return "That file is empty.";
  return null;
}

export function UploadView() {
  const { refresh } = useArchive();
  const [folder, setFolder] = useState<UploadFolderKey>("photographs");
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const meta = META[folder];

  function patch(id: string, update: Partial<QueueItem>) {
    setQueue((previous) => previous.map((item) => (item.id === id ? { ...item, ...update } : item)));
  }

  function enqueue(files: FileList | File[]) {
    const additions: QueueItem[] = Array.from(files).map((file) => {
      const problem = acceptsFile(folder, file);
      return {
        id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        status: problem ? "error" : "waiting",
        progress: 0,
        message: problem ?? undefined,
      };
    });
    setQueue((previous) => [...previous, ...additions]);
  }

  function uploadOne(item: QueueItem): Promise<void> {
    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      const url = `/api/upload?folder=${encodeURIComponent(folder)}&name=${encodeURIComponent(item.file.name)}`;
      xhr.open("POST", url);
      xhr.setRequestHeader("Content-Type", item.file.type || "application/octet-stream");
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          patch(item.id, { progress: Math.round((event.loaded / event.total) * 100) });
        }
      };
      xhr.onload = () => {
        let data: { item?: { name: string }; error?: string } = {};
        try {
          data = JSON.parse(xhr.responseText);
        } catch {
          data = {};
        }
        if (xhr.status >= 200 && xhr.status < 300 && data.item) {
          patch(item.id, { status: "done", progress: 100, storedName: data.item.name });
        } else {
          patch(item.id, { status: "error", message: data.error ?? "The upload did not finish." });
        }
        resolve();
      };
      xhr.onerror = () => {
        patch(item.id, { status: "error", message: "The connection dropped during the upload." });
        resolve();
      };
      patch(item.id, { status: "uploading", progress: 0, message: undefined });
      xhr.send(item.file);
    });
  }

  async function startQueue() {
    setBusy(true);
    const waiting = queue.filter((item) => item.status === "waiting");
    for (const item of waiting) {
      await uploadOne(item);
    }
    setBusy(false);
    await refresh();
  }

  const waiting = queue.filter((item) => item.status === "waiting").length;
  const completed = queue.filter((item) => item.status === "done").length;

  return (
    <section className="section" aria-labelledby="upload-heading">
      <div className="page-head">
        <div>
          <p className="eyebrow">Add to the archive</p>
          <h2 className="h2" id="upload-heading">Bring a memory in</h2>
        </div>
        <span className="section-note">Stored in Dropbox · originals kept</span>
      </div>

      <div className="upload-panel">
        <div>
          <p className="section-note" style={{ marginBottom: 8 }}>Where should it live?</p>
          <div className="chip-row" role="group" aria-label="Destination folder">
            {UPLOAD_FOLDER_META.map((entry) => (
              <button
                key={entry.key}
                type="button"
                className="chip"
                aria-pressed={folder === entry.key}
                onClick={() => setFolder(entry.key)}
                disabled={busy}
              >
                {entry.label}
              </button>
            ))}
          </div>
          <p className="section-note" style={{ margin: "12px 0 0", lineHeight: 1.7 }}>
            {meta.description} Up to {meta.maxMegabytes} MB per file.
          </p>
        </div>

        <div
          className={dragging ? "dropzone is-over" : "dropzone"}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            if (event.dataTransfer.files.length > 0) enqueue(event.dataTransfer.files);
          }}
        >
          <div className="glyph" aria-hidden="true">↥</div>
          <h3>Drop {meta.label.toLowerCase()} here</h3>
          <p>Files go straight to {meta.label} in the family Dropbox. Nothing is renamed, moved or replaced.</p>
          <button className="button" type="button" onClick={() => inputRef.current?.click()} disabled={busy}>
            <UploadIcon size={16} />
            Choose files
          </button>
          <input
            ref={inputRef}
            type="file"
            accept={meta.accept}
            multiple
            className="sr-only"
            onChange={(event) => {
              if (event.target.files?.length) enqueue(event.target.files);
              event.target.value = "";
            }}
          />
        </div>

        {queue.length > 0 ? (
          <>
            <div className="queue">
              {queue.map((item) => (
                <div className="queue-item" key={item.id}>
                  <div className="queue-head">
                    <span title={item.file.name}>{item.file.name}</span>
                    <span
                      className={`queue-status ${item.status === "done" ? "ok" : item.status === "error" ? "fail" : ""}`}
                    >
                      {item.status === "waiting"
                        ? formatBytes(item.file.size)
                        : item.status === "uploading"
                          ? `${item.progress}%`
                          : item.status === "done"
                            ? "Preserved"
                            : "Not uploaded"}
                    </span>
                  </div>
                  {item.status === "uploading" ? (
                    <div
                      className="progress"
                      role="progressbar"
                      aria-valuenow={item.progress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <i style={{ width: `${item.progress}%` }} />
                    </div>
                  ) : null}
                  {item.status === "done" && item.storedName && item.storedName !== item.file.name ? (
                    <p className="queue-note">
                      Dropbox kept the original name in use and saved this as “{item.storedName}”.
                    </p>
                  ) : null}
                  {item.status === "error" && item.message ? <p className="queue-note">{item.message}</p> : null}
                </div>
              ))}
            </div>
            <div className="form-actions">
              <button className="button" type="button" onClick={startQueue} disabled={busy || waiting === 0}>
                {busy ? "Uploading…" : `Upload ${waiting || ""}`.trim()}
              </button>
              <button
                className="button ghost"
                type="button"
                onClick={() => setQueue((previous) => previous.filter((item) => item.status === "uploading"))}
                disabled={busy}
              >
                Clear finished
              </button>
              {completed > 0 ? (
                <Link href="/gallery" className="text-link">
                  View in the gallery
                </Link>
              ) : null}
            </div>
          </>
        ) : null}
      </div>

      <div className="notice" style={{ marginTop: 22 }}>
        <strong>Safe by design.</strong>
        <p>
          Filenames, extensions, folders and sizes are validated on the server before a byte is stored. Uploads use
          Dropbox&apos;s add-and-autorename behaviour, so an existing original is never replaced.
        </p>
      </div>
    </section>
  );
}
