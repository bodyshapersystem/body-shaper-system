"use client";

import { useState, useTransition } from "react";
import { updatePackageTechnologies } from "./actions";
import type { PackageTechnologies, PackageTrackerRow } from "@/lib/tech-count";
import PackageWaves from "@/components/PackageWaves";
import { zonesFor, zoneShort } from "@/lib/tech-zones";

/**
 * Hub-only package tracker shown in the scheduler under the client
 * summary: one row per technology in the current package with
 * done / booked / left to book, and a check once it's complete.
 * Never rendered in the Client Portal.
 */
export default function PackageTracker({
  data,
  technologyOptions,
  onSaved,
}: {
  data: { assessmentId: string; system: string | null; pkg: PackageTechnologies | null; rows: PackageTrackerRow[] };
  technologyOptions: string[];
  onSaved: () => void;
}) {
  const [editing, setEditing] = useState(!data.pkg);
  const [since, setSince] = useState(data.pkg?.since ?? new Date().toISOString().slice(0, 10));
  const [items, setItems] = useState<{ name: string; total: string; zone: string; courtesy?: boolean }[]>(
    data.pkg?.items.map((i) => ({ name: i.name, total: String(i.total), zone: i.zone ?? "", courtesy: i.courtesy })) ?? [{ name: technologyOptions[0], total: "", zone: "" }]
  );
  const [label, setLabel] = useState(data.pkg?.label ?? "");
  const [adding, setAdding] = useState(false);
  // "name|zone" — a package line, or a technology not in the package yet
  const [addName, setAddName] = useState(data.pkg?.items[0] ? `${data.pkg.items[0].name}|${data.pkg.items[0].zone ?? ""}` : `${technologyOptions[0]}|`);
  const [addCount, setAddCount] = useState("1");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function save() {
    setError("");
    startTransition(async () => {
      const r = await updatePackageTechnologies(data.assessmentId, {
        since,
        items: items.map((i) => ({ name: i.name, total: Number(i.total), zone: i.zone || null, ...(i.courtesy ? { courtesy: true } : {}) })),
        label,
      });
      if ("error" in r && r.error) return setError(r.error);
      setEditing(false);
      onSaved();
    });
  }

  /** Quick "add more sessions": raises a technology's total, or adds it to the package. */
  function addSessions() {
    const n = Math.floor(Number(addCount));
    if (!data.pkg || !(n > 0)) return setError("Enter how many sessions to add.");
    setError("");
    const [name, zone] = addName.split("|");
    const same = (i: { name: string; zone?: string | null }) => i.name === name && (i.zone ?? "") === zone;
    const next = data.pkg.items.some(same)
      ? data.pkg.items.map((i) => (same(i) ? { ...i, total: i.total + n } : i))
      : [...data.pkg.items, { name, total: n, zone: zone || null }];
    startTransition(async () => {
      const r = await updatePackageTechnologies(data.assessmentId, { since: data.pkg!.since, items: next, label: data.pkg!.label ?? null });
      if ("error" in r && r.error) return setError(r.error);
      setAdding(false);
      setAddCount("1");
      onSaved();
    });
  }

  const totalLeft = data.rows.reduce((s, r) => s + (r.total - r.done), 0);

  return (
    <div className="pkt-card">
      <div className="pkt-head">
        <div>
          <p className="pkt-eyebrow">package tracker · hub only</p>
          <h4 className="pkt-title">{data.pkg?.label ?? data.system ?? "current package"}</h4>
        </div>
        {!editing && (
          <button type="button" className="pkt-link" onClick={() => setEditing(true)}>
            edit
          </button>
        )}
      </div>

      {!editing && data.pkg && (
        <>
          <PackageWaves rows={data.rows} compact />
          <p className="pkt-foot">
            {totalLeft === 0 ? "package complete" : `${totalLeft} treatment${totalLeft === 1 ? "" : "s"} left`} · since{" "}
            {new Date(data.pkg.since + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}
          </p>
          {!adding ? (
            <button type="button" className="pkt-link" style={{ marginTop: 10 }} onClick={() => setAdding(true)}>
              + add sessions
            </button>
          ) : (
            <div className="pkt-edit" style={{ marginTop: 12 }}>
              <div className="pkt-edit-row">
                <select className="sched-select" value={addName} onChange={(e) => setAddName(e.target.value)} aria-label="Technology">
                  {[
                    ...data.pkg.items.map((i) => ({ v: `${i.name}|${i.zone ?? ""}`, l: `${i.name}${i.zone ? ` · ${zoneShort(i.name, i.zone)}` : ""}` })),
                    ...technologyOptions.filter((n) => !data.pkg!.items.some((i) => i.name === n)).map((n) => ({ v: `${n}|`, l: n })),
                  ].map((o) => (
                    <option key={o.v} value={o.v}>
                      {o.l}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  inputMode="numeric"
                  className="sched-inline-input"
                  style={{ width: 60, textAlign: "center" }}
                  value={addCount}
                  onChange={(e) => setAddCount(e.target.value)}
                  aria-label="Sessions to add"
                />
              </div>
              {error && <p className="sched-error">{error}</p>}
              <div style={{ display: "flex", gap: 10 }}>
                <button type="button" className="sched-cta" onClick={addSessions} disabled={isPending}>
                  {isPending ? "Saving…" : "Add to package"}
                </button>
                <button type="button" className="sched-secondary-btn" onClick={() => { setAdding(false); setError(""); }}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {editing && (
        <div className="pkt-edit">
          {items.map((it, idx) => (
            <div key={idx} className="pkt-edit-row">
              <select
                className="sched-select"
                value={it.name}
                onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))}
              >
                {[...new Set([...technologyOptions, it.name])].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              {zonesFor(it.name).length > 0 && (
                <select
                  className="sched-select"
                  value={it.zone}
                  onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, zone: e.target.value } : x)))}
                  aria-label="Area"
                >
                  <option value="">all areas</option>
                  {zonesFor(it.name).some((z) => z.key.startsWith("legs-")) && <option value="legs">legs (front + back)</option>}
                  {zonesFor(it.name).map((z) => (
                    <option key={z.key} value={z.key}>
                      {zoneShort(it.name, z.key)}
                    </option>
                  ))}
                </select>
              )}
              <input
                type="number"
                min={1}
                inputMode="numeric"
                placeholder="#"
                className="sched-inline-input"
                style={{ width: 60, textAlign: "center" }}
                value={it.total}
                onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, total: e.target.value } : x)))}
                aria-label="Sessions in package"
              />
              <label className="pkt-since" style={{ flexDirection: "row", alignItems: "center", gap: 6, margin: 0 }}>
                <input
                  type="checkbox"
                  checked={!!it.courtesy}
                  onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? { ...x, courtesy: e.target.checked } : x)))}
                />
                courtesy
              </label>
              <button type="button" className="pkt-link" onClick={() => setItems((p) => p.filter((_, i) => i !== idx))} aria-label="Remove">
                ×
              </button>
            </div>
          ))}
          <button
            type="button"
            className="pkt-link"
            onClick={() => setItems((p) => [...p, { name: technologyOptions.find((n) => !p.some((x) => x.name === n)) ?? technologyOptions[0], total: "", zone: "" }])}
          >
            + add technology
          </button>
          <label className="pkt-since">
            package name (optional)
            <input type="text" className="sched-select" value={label} placeholder={data.system ?? "e.g. Exilis Sculpt · 4 sessions"} onChange={(e) => setLabel(e.target.value)} maxLength={80} />
          </label>
          <label className="pkt-since">
            package started
            <input type="date" className="sched-select" value={since} onChange={(e) => setSince(e.target.value)} />
          </label>
          <p className="pkt-hint">Progress comes from the # on each completed appointment — start the # at 1 for a new package.</p>
          {error && <p className="sched-error">{error}</p>}
          <div style={{ display: "flex", gap: 10 }}>
            <button type="button" className="sched-cta" onClick={save} disabled={isPending}>
              {isPending ? "Saving…" : "Save package"}
            </button>
            {data.pkg && (
              <button type="button" className="sched-secondary-btn" onClick={() => setEditing(false)}>
                Cancel
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
