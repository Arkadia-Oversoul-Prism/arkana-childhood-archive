"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useArchive } from "@/components/archive-context";
import { EvidenceThumb } from "@/components/media-card";
import { formatBytes, formatDate, formatShortDate, type LettersBundle } from "@/lib/shared";

type Selection = { kind: "record"; id: string } | { kind: "file"; path: string } | null;

export function LettersView({ bundle }: { bundle: LettersBundle }) {
  const { media, openLightbox } = useArchive();
  const [selection, setSelection] = useState<Selection>(null);

  useEffect(() => {
    if (selection) return;
    if (bundle.records[0]) setSelection({ kind: "record", id: bundle.records[0].id });
    else if (bundle.files[0]) setSelection({ kind: "file", path: bundle.files[0].path });
  }, [bundle, selection]);

  const selectedRecord =
    selection?.kind === "record" ? bundle.records.find((record) => record.id === selection.id) ?? null : null;
  const selectedFile =
    selection?.kind === "file" ? bundle.files.find((file) => file.path === selection.path) ?? null : null;

  const total = bundle.records.length + bundle.files.length;

  return (
    <section className="section" aria-labelledby="letters-heading">
      <div className="page-head">
        <div>
          <p className="eyebrow">For her future self</p>
          <h2 className="h2" id="letters-heading">Letters</h2>
        </div>
        <Link href="/memories?new=letter" className="button small">
          Write a letter
        </Link>
      </div>

      {bundle.warnings.length > 0 ? (
        <div className="notice">
          <strong>Some letters needed attention.</strong>
          <p>{bundle.warnings.join(" · ")}</p>
        </div>
      ) : null}

      {total === 0 ? (
        <div className="empty">
          <div className="glyph" aria-hidden="true">✉</div>
          <h3>No letters have been kept yet.</h3>
          <p>
            A letter can be written as a record in the letter category, or placed directly in 08_LETTERS. Both are
            read here without moving or changing the original.
          </p>
          <Link href="/memories?new=letter" className="button small">
            Write the first letter
          </Link>
        </div>
      ) : (
        <div className="letters-layout">
          <div className="letter-list">
            {bundle.records.map((record) => (
              <button
                key={record.id}
                type="button"
                className={`letter-row${selection?.kind === "record" && selection.id === record.id ? " is-active" : ""}`}
                onClick={() => setSelection({ kind: "record", id: record.id })}
              >
                <strong>{record.title}</strong>
                <span>
                  {record.date ? formatShortDate(record.date) : "Date not recorded"}
                  {record.contributor ? ` · ${record.contributor}` : ""}
                </span>
              </button>
            ))}
            {bundle.files.map((file) => (
              <button
                key={file.path}
                type="button"
                className={`letter-row${selection?.kind === "file" && selection.path === file.path ? " is-active" : ""}`}
                onClick={() => setSelection({ kind: "file", path: file.path })}
              >
                <strong>{file.name}</strong>
                <span>
                  {file.modified ? formatShortDate(file.modified) : "Kept in 08_LETTERS"}
                  {file.text === null ? " · original file" : ""}
                </span>
              </button>
            ))}
          </div>

          <div className="letter-reader">
            {selectedRecord ? (
              <article className="letter-paper">
                <p className="eyebrow">A letter</p>
                <h2>{selectedRecord.title}</h2>
                <div className="meta-line">
                  <span>{selectedRecord.date ? formatDate(selectedRecord.date) : "Date not recorded"}</span>
                  {selectedRecord.contributor ? <span>From {selectedRecord.contributor}</span> : null}
                </div>
                <p className="letter-body">{selectedRecord.narrative || "No words were written for this letter."}</p>
                {selectedRecord.tags.length > 0 ? (
                  <div className="tag-row">
                    {selectedRecord.tags.map((tag) => (
                      <span className="tag" key={tag}>{tag}</span>
                    ))}
                  </div>
                ) : null}
                {selectedRecord.mediaPaths.length > 0 ? (
                  <div className="evidence-row" style={{ marginTop: 22 }}>
                    {selectedRecord.mediaPaths.map((path) => (
                      <EvidenceThumb key={path} path={path} onOpen={() => openLightbox(path, media)} />
                    ))}
                  </div>
                ) : null}
                <p className="letter-signature">Kept for Arkana, to read when she is ready.</p>
                <div className="form-actions">
                  <Link href={`/memories?record=${selectedRecord.id}`} className="text-link">
                    Read in memories
                  </Link>
                </div>
              </article>
            ) : selectedFile ? (
              <article className="letter-paper">
                <p className="eyebrow">A keepsake in 08_LETTERS</p>
                <h2>{selectedFile.name}</h2>
                <div className="meta-line">
                  <span>{selectedFile.modified ? formatDate(selectedFile.modified) : "Date not recorded"}</span>
                  {selectedFile.size !== null ? <span>{formatBytes(selectedFile.size)}</span> : null}
                </div>
                {selectedFile.text !== null ? (
                  <p className="letter-body">{selectedFile.text}</p>
                ) : (
                  <p className="letter-body">
                    This letter is kept as an original file in Dropbox. It is not converted, moved or changed here.
                  </p>
                )}
                <p className="letter-signature">The original remains in the family Dropbox.</p>
              </article>
            ) : (
              <div className="empty">
                <div className="glyph" aria-hidden="true">✉</div>
                <h3>Choose a letter</h3>
                <p>Select a letter to read it in full.</p>
              </div>
            )}
          </div>
        </div>
      )}

      <p className="section-note" style={{ marginTop: 18 }}>
        Letters are never edited or deleted from this page. Corrections happen directly in Dropbox.
      </p>
    </section>
  );
}
