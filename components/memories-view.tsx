"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useArchive } from "@/components/archive-context";
import { CheckIcon, PlusIcon, SearchIcon } from "@/components/icons";
import { EvidenceThumb, MediaThumb } from "@/components/media-card";
import {
  CATEGORY_LABELS,
  MEMORY_CATEGORIES,
  formatDate,
  formatShortDate,
  isMemoryCategory,
  type MediaItem,
  type MemoryCategory,
  type MemoryRecord,
} from "@/lib/shared";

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

function dateLine(record: MemoryRecord): string {
  if (!record.date) return "Date not recorded";
  return `${formatDate(record.date)}${record.dateApproximate ? " · approximate" : ""}`;
}

export function MemoriesView() {
  const { records, media, errors, warnings, loading, openLightbox, refresh } = useArchive();
  const searchParams = useSearchParams();
  const router = useRouter();
  const recordParam = searchParams.get("record");
  const newParam = searchParams.get("new");

  const [selectedId, setSelectedId] = useState<string | null>(() => recordParam);
  const [editing, setEditing] = useState<{ mode: "new"; category: MemoryCategory } | { mode: "edit"; id: string } | null>(
    () => (newParam !== null ? { mode: "new", category: isMemoryCategory(newParam) ? newParam : "memory" } : null),
  );
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<MemoryCategory | "all">("all");

  useEffect(() => {
    if (recordParam) {
      setSelectedId(recordParam);
      setEditing(null);
    }
  }, [recordParam]);

  useEffect(() => {
    if (newParam !== null) {
      setEditing({ mode: "new", category: isMemoryCategory(newParam) ? newParam : "memory" });
    }
  }, [newParam]);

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

  const firstFilteredId = filtered[0]?.id ?? null;
  useEffect(() => {
    if (editing) return;
    if (selectedId && filtered.some((record) => record.id === selectedId)) return;
    setSelectedId(firstFilteredId);
  }, [editing, filtered, firstFilteredId, selectedId]);

  const selected = records.find((record) => record.id === selectedId) ?? filtered[0] ?? null;
  const editingRecord = editing?.mode === "edit" ? records.find((record) => record.id === editing.id) ?? null : null;

  function selectRecord(id: string) {
    setSelectedId(id);
    setEditing(null);
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 899px)").matches) {
      window.requestAnimationFrame(() => {
        document.getElementById("journal-detail")?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }

  function openNew() {
    setEditing({ mode: "new", category: "memory" });
    router.replace("/memories?new=1");
  }

  function cancelEditing() {
    setEditing(null);
    router.replace(selectedId ? `/memories?record=${selectedId}` : "/memories");
  }

  return (
    <section className="section" aria-labelledby="memories-heading" aria-busy={loading || undefined}>
      <div className="page-head">
        <div>
          <p className="eyebrow">The family journal</p>
          <h2 className="h2" id="memories-heading">Memories &amp; stories</h2>
        </div>
        <button className="button small" type="button" onClick={openNew}>
          <PlusIcon size={14} />
          New record
        </button>
      </div>

      {errors.memories ? (
        <div className="notice error" role="alert">
          <strong>Records could not be read.</strong>
          <p>{errors.memories}</p>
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
          key={editing.mode === "edit" ? editing.id : `new-${editing.category}`}
          record={editingRecord}
          initialCategory={editing.mode === "new" ? editing.category : undefined}
          mediaItems={media}
          onCancel={cancelEditing}
          onSaved={async (saved) => {
            await refresh();
            setSelectedId(saved.id);
            setEditing(null);
            router.replace(`/memories?record=${saved.id}`);
          }}
        />
      ) : (
        <div className="journal-layout">
          <div>
            <div className="search-field" style={{ marginBottom: 12 }}>
              <SearchIcon />
              <input
                type="search"
                className="input"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search titles, words, people"
                aria-label="Search memory records"
              />
            </div>
            <div className="chip-row wrap" role="group" aria-label="Filter records by kind" style={{ marginBottom: 12 }}>
              <button className="chip" type="button" aria-pressed={category === "all"} onClick={() => setCategory("all")}>
                All
                <span className="chip-count">{records.length}</span>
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

            {filtered.length === 0 ? (
              <div className="empty">
                <div className="glyph" aria-hidden="true">✎</div>
                <h3>{records.length === 0 ? "The first page is still blank." : "No records match."}</h3>
                <p>
                  {records.length === 0
                    ? "Write what happened, in your own words. Dates are only added when they are known."
                    : "Try a different search, or choose another kind of record."}
                </p>
                {records.length === 0 ? (
                  <button className="button small" type="button" onClick={openNew}>
                    Write the first memory
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="journal-list">
                {filtered.map((record) => (
                  <button
                    key={record.id}
                    type="button"
                    className={`journal-row${record.id === selected?.id ? " is-active" : ""}`}
                    onClick={() => {
                      selectRecord(record.id);
                      router.replace(`/memories?record=${record.id}`);
                    }}
                  >
                    <span className="journal-row-top">
                      <h3>{record.title}</h3>
                      <span className="journal-date">
                        {record.dateUnknown || !record.date ? "Date unknown" : formatShortDate(record.date)}
                        {record.dateApproximate ? " · approx" : ""}
                      </span>
                    </span>
                    <span className="journal-kind">{CATEGORY_LABELS[record.category]}</span>
                    {record.narrative ? <span className="journal-excerpt">{record.narrative}</span> : null}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="journal-detail-wrap" id="journal-detail">
            {selected ? (
              <MemoryDetail
                record={selected}
                onOpenMedia={(path) => openLightbox(path, media)}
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
  onOpenMedia,
  onEdit,
}: {
  record: MemoryRecord;
  onOpenMedia: (path: string) => void;
  onEdit: () => void;
}) {
  return (
    <article className="journal-detail">
      <p className="eyebrow">{CATEGORY_LABELS[record.category]}</p>
      <h2>{record.title}</h2>
      <div className="meta-line">
        <span>{dateLine(record)}</span>
        {record.contributor ? <span>By {record.contributor}</span> : null}
        {record.milestone?.stage ? <span>{record.milestone.stage}</span> : null}
      </div>

      {record.narrative ? (
        <p className="prose">{record.narrative}</p>
      ) : (
        <p className="prose muted">No narrative was written for this record.</p>
      )}

      {record.milestone ? (
        <div className="meta-line">
          <span>Milestone</span>
          <span>{[record.milestone.stage, record.milestone.label].filter(Boolean).join(" · ")}</span>
        </div>
      ) : null}

      {record.tags.length > 0 ? (
        <div className="tag-row">
          {record.tags.map((tag) => (
            <span className="tag" key={tag}>{tag}</span>
          ))}
        </div>
      ) : null}

      {record.mediaPaths.length > 0 ? (
        <div style={{ marginTop: 22 }}>
          <p className="section-note" style={{ marginBottom: 8 }}>Related evidence</p>
          <div className="evidence-grid">
            {record.mediaPaths.map((path) => (
              <EvidenceThumb key={path} path={path} onOpen={() => onOpenMedia(path)} />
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

function MemoryEditor({
  record,
  initialCategory,
  mediaItems,
  onCancel,
  onSaved,
}: {
  record: MemoryRecord | null;
  initialCategory?: MemoryCategory;
  mediaItems: MediaItem[];
  onCancel: () => void;
  onSaved: (record: MemoryRecord) => Promise<void>;
}) {
  const [draft, setDraft] = useState<Draft>(
    record ? draftFromRecord(record) : { ...EMPTY_DRAFT, category: initialCategory ?? "memory" },
  );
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

  const dateMissing = !draft.dateUnknown && !draft.date;

  return (
    <div className="journal-detail">
      <p className="eyebrow">{record ? "Edit record" : "New record"}</p>
      <h2>{record ? record.title : "A new page"}</h2>
      <p className="section-note" style={{ margin: "8px 0 22px", lineHeight: 1.7 }}>
        Write only what is known. Leave the date unknown rather than guessing.
      </p>

      <div className="form-grid">
        <div className="form-row">
          <label htmlFor="memory-title">Title</label>
          <input
            id="memory-title"
            className="input"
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
              className="select"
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
              className="input"
              type="date"
              value={draft.date}
              disabled={draft.dateUnknown}
              onChange={(event) => update("date", event.target.value)}
            />
          </div>
        </div>

        <div className="form-row" style={{ gap: 8 }}>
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
            className="textarea"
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
              className="input"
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
              className="input"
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
              className="input"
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
              className="input"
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
              <button
                key={item.id}
                type="button"
                className="media-pick"
                aria-pressed={draft.mediaPaths.includes(item.path)}
                onClick={() => toggleMedia(item.path)}
                title={item.name}
                aria-label={`${draft.mediaPaths.includes(item.path) ? "Remove" : "Attach"} ${item.name}`}
              >
                {item.kind === "image" ? (
                  <MediaThumb path={item.path} alt="" size="w256h256" fallback="✦" />
                ) : (
                  <span>{item.kind === "video" ? "▷" : item.kind === "audio" ? "♪" : "❧"}</span>
                )}
              </button>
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
        {dateMissing ? (
          <p className="section-note">Add a documented date, or mark that the exact date is not known.</p>
        ) : null}

        <div className="form-actions">
          <button className="button" type="button" onClick={save} disabled={saving || !draft.title.trim() || dateMissing}>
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
