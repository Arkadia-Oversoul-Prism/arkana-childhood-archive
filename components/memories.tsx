"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckIcon, PlusIcon, SearchIcon } from "@/components/icons";
import {
  CATEGORY_LABELS,
  MEMORY_CATEGORIES,
  formatShortDate,
  type MediaItem,
  type MemoryCategory,
  type MemoryRecord,
} from "@/lib/shared";

type Props = {
  records: MemoryRecord[];
  loading: boolean;
  error: string;
  warnings: string[];
  mediaItems: MediaItem[];
  links: Record<string, string | null>;
  requestLink: (path: string) => Promise<string | null>;
  onRefresh: () => Promise<void>;
  onOpenMedia: (path: string) => void;
};

type Draft = {
  title: string;
  date: string;
  dateApproximate: boolean;
  dateUnknown: boolean;
  category: MemoryCategory;
  narrative: string;
  tags: string;
  contributor: string;
  milestoneStage: string;
  milestoneLabel: string;
  mediaPaths: string[];
};

const EMPTY_DRAFT: Draft = {
  title: "",
  date: "",
  dateApproximate: false,
  dateUnknown: false,
  category: "memory",
  narrative: "",
  tags: "",
  contributor: "",
  milestoneStage: "",
  milestoneLabel: "",
  mediaPaths: [],
};

function draftFromRecord(record: MemoryRecord): Draft {
  return {
    title: record.title,
    date: record.date ?? "",
    dateApproximate: record.dateApproximate,
    dateUnknown: record.dateUnknown || !record.date,
    category: record.category,
    narrative: record.narrative,
    tags: record.tags.join(", "),
    contributor: record.contributor,
    milestoneStage: record.milestone?.stage ?? "",
    milestoneLabel: record.milestone?.label ?? "",
    mediaPaths: record.mediaPaths,
  };
}

export function Memories({ records, loading, error, warnings, mediaItems, links, requestLink, onRefresh, onOpenMedia }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ mode: "new" } | { mode: "edit"; id: string } | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<MemoryCategory | "all">("all");

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return records.filter((record) => {
      if (category !== "all" && record.category !== category) return false;
      if (!needle) return true;
      return [record.title, record.narrative, record.contributor, ...record.tags]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [records, query, category]);

  useEffect(() => {
    if (!selectedId && records.length > 0) setSelectedId(records[0].id);
    if (selectedId && !records.some((record) => record.id === selectedId)) setSelectedId(records[0]?.id ?? null);
  }, [records, selectedId]);

  const selected = records.find((record) => record.id === selectedId) ?? null;
  const editingRecord =
    editing?.mode === "edit" ? records.find((record) => record.id === editing.id) ?? null : null;

  return (
    <section className="section" aria-labelledby="memories-heading">
      <div className="section-head">
        <div>
          <p className="eyebrow">Written memories</p>
          <h2 id="memories-heading">The record</h2>
        </div>
        <button className="button small" type="button" onClick={() => setEditing({ mode: "new" })}>
          <PlusIcon size={14} />
          New record
        </button>
      </div>

      {error ? (
        <div className="notice error" role="alert">
          <strong>Records could not be read.</strong>
          <p>{error}</p>
        </div>
      ) : null}

      {warnings.length > 0 ? (
        <div className="notice">
          <strong>Some records needed attention.</strong>
          <p>{warnings.join(" · ")}</p>
        </div>
      ) : null}

      {editing ? (
        <MemoryEditor
          key={editing.mode === "edit" ? editing.id : "new"}
          record={editingRecord}
          mediaItems={mediaItems}
          links={links}
          requestLink={requestLink}
          onCancel={() => setEditing(null)}
          onSaved={async (saved) => {
            await onRefresh();
            setSelectedId(saved.id);
            setEditing(null);
          }}
        />
      ) : (
        <div className="memory-layout">
          <div>
            <div className="search" style={{ marginBottom: 14 }}>
              <SearchIcon />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search titles, words, people"
                aria-label="Search memory records"
              />
            </div>
            <div className="filter-row" role="group" aria-label="Filter records by kind" style={{ marginBottom: 12 }}>
              <button className="chip" type="button" aria-pressed={category === "all"} onClick={() => setCategory("all")}>
                All
              </button>
              {MEMORY_CATEGORIES.map((key) => (
                <button
                  key={key}
                  className="chip"
                  type="button"
                  aria-pressed={category === key}
                  onClick={() => setCategory(key)}
                >
                  {CATEGORY_LABELS[key]}
                </button>
              ))}
            </div>

            {loading ? <p className="state">Gathering the written record…</p> : null}

            {!loading && filtered.length === 0 ? (
              <div className="empty">
                <div className="glyph" aria-hidden="true">✎</div>
                <h3>{records.length === 0 ? "The first page is still blank." : "No records match."}</h3>
                <p>
                  {records.length === 0
                    ? "Write what happened, in your own words. Dates are only added when they are known."
                    : "Try a different search, or choose another kind of record."}
                </p>
              </div>
            ) : null}

            <div className="memory-list">
              {filtered.map((record) => (
                <button
                  key={record.id}
                  type="button"
                  className={`memory-row${record.id === selectedId ? " is-active" : ""}`}
                  onClick={() => setSelectedId(record.id)}
                >
                  <span className="memory-row-top">
                    <h3>{record.title}</h3>
                    <span className="memory-date">
                      {record.dateUnknown || !record.date ? "Date unknown" : formatShortDate(record.date)}
                      {record.dateApproximate ? " · approx" : ""}
                    </span>
                  </span>
                  <span className="section-note">{CATEGORY_LABELS[record.category]}</span>
                  {record.narrative ? <p className="memory-excerpt">{record.narrative}</p> : null}
                  {record.tags.length > 0 ? (
                    <span className="tag-row">
                      {record.tags.map((tag) => (
                        <span className="tag" key={tag}>{tag}</span>
                      ))}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          </div>

          <div>
            {selected ? (
              <MemoryDetail
                record={selected}
                links={links}
                requestLink={requestLink}
                onOpenMedia={onOpenMedia}
                onEdit={() => setEditing({ mode: "edit", id: selected.id })}
              />
            ) : (
              <div className="empty">
                <div className="glyph" aria-hidden="true">❧</div>
                <h3>A record, held in trust</h3>
                <p>Choose a record to read it, or begin a new one.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function MemoryDetail({
  record,
  links,
  requestLink,
  onOpenMedia,
  onEdit,
}: {
  record: MemoryRecord;
  links: Record<string, string | null>;
  requestLink: (path: string) => Promise<string | null>;
  onOpenMedia: (path: string) => void;
  onEdit: () => void;
}) {
  return (
    <article className="detail-panel">
      <p className="eyebrow">{CATEGORY_LABELS[record.category]}</p>
      <h2>{record.title}</h2>
      <div className="detail-meta">
        <span>
          {record.dateUnknown || !record.date ? "Date not recorded" : formatShortDate(record.date)}
          {record.dateApproximate ? " (approximate)" : ""}
        </span>
        {record.contributor ? <span>By {record.contributor}</span> : null}
      </div>

      {record.narrative ? (
        <p className="prose">{record.narrative}</p>
      ) : (
        <p className="prose" style={{ color: "var(--muted)" }}>
          No narrative was written for this record.
        </p>
      )}

      {record.milestone ? (
        <div className="detail-meta" style={{ marginTop: 6 }}>
          <span>Milestone</span>
          <span>{[record.milestone.stage, record.milestone.label].filter(Boolean).join(" · ")}</span>
        </div>
      ) : null}

      {record.tags.length > 0 ? (
        <div className="tag-row" style={{ marginBottom: 16 }}>
          {record.tags.map((tag) => (
            <span className="tag" key={tag}>{tag}</span>
          ))}
        </div>
      ) : null}

      {record.mediaPaths.length > 0 ? (
        <div>
          <p className="section-note" style={{ marginBottom: 8 }}>Related evidence</p>
          <div className="evidence">
            {record.mediaPaths.map((path) => (
              <EvidenceThumb
                key={path}
                path={path}
                links={links}
                requestLink={requestLink}
                onOpen={() => onOpenMedia(path)}
              />
            ))}
          </div>
        </div>
      ) : null}

      <div className="provenance">
        <span>Contributor: {record.contributor || "not recorded"}</span>
        <span>Created {formatShortDate(record.createdAt)}</span>
        <span>Last modified {formatShortDate(record.updatedAt)}</span>
        <span>Stored in Dropbox as {record.id}.json and {record.id}.md</span>
      </div>

      <div className="ai-note">
        AI assistance is not enabled. Nothing on this page was generated or inferred by a machine; every word was
        written by a parent.
      </div>

      <div className="form-actions" style={{ marginTop: 18 }}>
        <button className="button small ghost" type="button" onClick={onEdit}>
          Edit this record
        </button>
      </div>
    </article>
  );
}

function EvidenceThumb({
  path,
  links,
  requestLink,
  onOpen,
}: {
  path: string;
  links: Record<string, string | null>;
  requestLink: (path: string) => Promise<string | null>;
  onOpen: () => void;
}) {
  const name = path.split("/").pop() ?? path;
  const url = links[path] ?? null;
  const looksVisual = /\.(jpe?g|png|gif|webp|heic|heif|avif|tiff?|bmp|mp4|mov|m4v|webm)$/i.test(name);

  useEffect(() => {
    if (looksVisual) void requestLink(path);
  }, [looksVisual, path, requestLink]);

  return (
    <button type="button" onClick={onOpen} title={path}>
      {looksVisual && url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" />
      ) : null}
      <span>{name}</span>
    </button>
  );
}

function MemoryEditor({
  record,
  mediaItems,
  links,
  requestLink,
  onCancel,
  onSaved,
}: {
  record: MemoryRecord | null;
  mediaItems: MediaItem[];
  links: Record<string, string | null>;
  requestLink: (path: string) => Promise<string | null>;
  onCancel: () => void;
  onSaved: (record: MemoryRecord) => Promise<void>;
}) {
  const [draft, setDraft] = useState<Draft>(record ? draftFromRecord(record) : EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState("");

  function update<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((previous) => ({ ...previous, [key]: value }));
  }

  function toggleMedia(path: string) {
    setDraft((previous) => ({
      ...previous,
      mediaPaths: previous.mediaPaths.includes(path)
        ? previous.mediaPaths.filter((value) => value !== path)
        : [...previous.mediaPaths, path],
    }));
  }

  async function save() {
    setSaving(true);
    setErrors([]);
    setMessage("");
    const payload = {
      title: draft.title,
      date: draft.dateUnknown ? null : draft.date || null,
      dateApproximate: draft.dateUnknown ? false : draft.dateApproximate,
      dateUnknown: draft.dateUnknown,
      category: draft.category,
      narrative: draft.narrative,
      mediaPaths: draft.mediaPaths,
      tags: draft.tags.split(",").map((tag) => tag.trim()).filter(Boolean),
      contributor: draft.contributor,
      milestone:
        draft.milestoneStage.trim() || draft.milestoneLabel.trim()
          ? { stage: draft.milestoneStage, label: draft.milestoneLabel }
          : null,
    };

    try {
      const response = await fetch(record ? `/api/memories/${record.id}` : "/api/memories", {
        method: record ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json().catch(() => ({}))) as {
        record?: MemoryRecord;
        error?: string;
        details?: string[];
      };
      if (!response.ok || !data.record) {
        setErrors(data.details?.length ? data.details : [data.error ?? "The record could not be saved."]);
        setSaving(false);
        return;
      }
      setMessage("Saved to Dropbox.");
      await onSaved(data.record);
    } catch {
      setErrors(["The record could not be saved. Check the connection and try again."]);
      setSaving(false);
    }
  }

  return (
    <div className="detail-panel" style={{ marginTop: 8 }}>
      <p className="eyebrow">{record ? "Edit record" : "New record"}</p>
      <h2>{record ? record.title : "A new page"}</h2>
      <p className="section-note" style={{ marginBottom: 20 }}>
        Write only what is known. Leave the date unknown rather than guessing.
      </p>

      <div className="form-grid">
        <div className="form-row">
          <label htmlFor="memory-title">Title</label>
          <input
            id="memory-title"
            type="text"
            value={draft.title}
            maxLength={200}
            onChange={(event) => update("title", event.target.value)}
            placeholder="The morning she first laughed"
          />
        </div>

        <div className="form-row two">
          <div className="form-row">
            <label htmlFor="memory-category">Kind of record</label>
            <select
              id="memory-category"
              value={draft.category}
              disabled={Boolean(record)}
              onChange={(event) => update("category", event.target.value as MemoryCategory)}
            >
              {MEMORY_CATEGORIES.map((key) => (
                <option key={key} value={key}>
                  {CATEGORY_LABELS[key]}
                </option>
              ))}
            </select>
            {record ? <span className="section-note">A record cannot change kind after it is created.</span> : null}
          </div>
          <div className="form-row">
            <label htmlFor="memory-date">Date</label>
            <input
              id="memory-date"
              type="date"
              value={draft.date}
              disabled={draft.dateUnknown}
              onChange={(event) => update("date", event.target.value)}
            />
          </div>
        </div>

        <div className="form-row" style={{ gap: 10 }}>
          <label className="checkline">
            <input
              type="checkbox"
              checked={draft.dateUnknown}
              onChange={(event) => update("dateUnknown", event.target.checked)}
            />
            The exact date is not known
          </label>
          <label className="checkline">
            <input
              type="checkbox"
              checked={draft.dateApproximate}
              disabled={draft.dateUnknown}
              onChange={(event) => update("dateApproximate", event.target.checked)}
            />
            The date is approximate
          </label>
        </div>

        <div className="form-row">
          <label htmlFor="memory-narrative">Your words</label>
          <textarea
            id="memory-narrative"
            value={draft.narrative}
            onChange={(event) => update("narrative", event.target.value)}
            placeholder="What happened, in your own words…"
          />
        </div>

        <div className="form-row two">
          <div className="form-row">
            <label htmlFor="memory-tags">Tags</label>
            <input
              id="memory-tags"
              type="text"
              value={draft.tags}
              onChange={(event) => update("tags", event.target.value)}
              placeholder="first word, garden, grandmother"
            />
          </div>
          <div className="form-row">
            <label htmlFor="memory-contributor">Written by</label>
            <input
              id="memory-contributor"
              type="text"
              value={draft.contributor}
              maxLength={100}
              onChange={(event) => update("contributor", event.target.value)}
              placeholder="Mama, Papa, Amma…"
            />
          </div>
        </div>

        <div className="form-row two">
          <div className="form-row">
            <label htmlFor="milestone-stage">Milestone stage</label>
            <input
              id="milestone-stage"
              type="text"
              value={draft.milestoneStage}
              onChange={(event) => update("milestoneStage", event.target.value)}
              placeholder="e.g. First words"
            />
          </div>
          <div className="form-row">
            <label htmlFor="milestone-label">Milestone note</label>
            <input
              id="milestone-label"
              type="text"
              value={draft.milestoneLabel}
              onChange={(event) => update("milestoneLabel", event.target.value)}
              placeholder="Optional detail"
            />
          </div>
        </div>

        <div className="form-row">
          <label>Related media</label>
          <div className="media-picker">
            {mediaItems.length === 0 ? (
              <p className="section-note" style={{ padding: 8 }}>No media is available to attach yet.</p>
            ) : null}
            {mediaItems.map((item) => (
              <MediaPick
                key={item.id}
                item={item}
                selected={draft.mediaPaths.includes(item.path)}
                url={links[item.path] ?? null}
                requestLink={requestLink}
                onToggle={() => toggleMedia(item.path)}
              />
            ))}
          </div>
          {draft.mediaPaths.length > 0 ? (
            <div className="selected-media">
              {draft.mediaPaths.map((path) => (
                <button key={path} type="button" onClick={() => toggleMedia(path)}>
                  {path.split("/").pop()} ✕
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {errors.length > 0 ? (
          <ul className="form-errors" role="alert">
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        ) : null}
        {message ? <p className="form-notice">{message}</p> : null}

        <div className="form-actions">
          <button className="button" type="button" onClick={save} disabled={saving || !draft.title.trim()}>
            <CheckIcon size={15} />
            {saving ? "Saving…" : record ? "Save changes" : "Create record"}
          </button>
          <button className="button ghost" type="button" onClick={onCancel} disabled={saving}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

function MediaPick({
  item,
  selected,
  url,
  requestLink,
  onToggle,
}: {
  item: MediaItem;
  selected: boolean;
  url: string | null;
  requestLink: (path: string) => Promise<string | null>;
  onToggle: () => void;
}) {
  useEffect(() => {
    if (item.kind === "image") void requestLink(item.path);
  }, [item.kind, item.path, requestLink]);

  return (
    <button
      type="button"
      className="media-pick"
      aria-pressed={selected}
      onClick={onToggle}
      title={item.name}
      aria-label={`${selected ? "Remove" : "Attach"} ${item.name}`}
    >
      {item.kind === "image" && url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" />
      ) : (
        <span>{item.name}</span>
      )}
    </button>
  );
}
