/**
 * Per-technology session count ("Exilis #3", "Endospheres #1").
 *
 * Each entry in Appointment.technologies can carry an optional
 * `number` — the specialist's own running count for that technology
 * inside the client's current package. It is always editable by hand
 * (a new package starts again at 1), and the scheduler only *suggests*
 * the next number from the client's most recent numbered appointment.
 */

export type TechEntry = { name: string; number?: number | null; zone?: string | null; [key: string]: unknown };

/** "Exilis Elite™" / "Exilis" / "EMS™" / "EMS" → comparable key. */
export function techKey(name: string): string {
  return name
    .replace(/[™®]/g, "")
    .replace(/elite/i, "")
    .trim()
    .toLowerCase();
}

/** "Exilis Elite™ #3" — or just the name when no count was entered. */
export function formatTech(t: { name: string; number?: number | null }): string {
  return t.number ? `${t.name} #${t.number}` : t.name;
}

export function formatTechList(list: { name: string; number?: number | null }[] | null | undefined): string {
  return (list ?? []).map(formatTech).join(" + ");
}

/**
 * Next suggested number per technology: the most recent (by date)
 * non-cancelled appointment that has a number for that technology,
 * plus one. Technologies never numbered get no suggestion.
 */
export function suggestNextTechNumbers(
  appointments: { startsAt: Date | string; technologies: unknown }[]
): Record<string, number> {
  const sorted = [...appointments].sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime());
  const next: Record<string, number> = {};
  for (const a of sorted) {
    if (!Array.isArray(a.technologies)) continue;
    for (const t of a.technologies as TechEntry[]) {
      if (!t?.name || typeof t.number !== "number") continue;
      const key = techKey(t.name);
      if (next[key] === undefined) next[key] = t.number + 1;
    }
  }
  return next;
}

/* ------------------------------------------------------------------ */
/* Package tracker (Hub-only)                                          */
/* ------------------------------------------------------------------ */

/** Stored on BlueprintAssessment.packageTechnologies. */
export type PackageTechnologies = {
  /** yyyy-mm-dd — appointments before this belong to an earlier package. */
  since: string;
  /** `zone` (optional) splits one technology by area, e.g. Exilis legs-front 4 + legs-back 4. */
  items: { name: string; total: number; zone?: string | null; courtesy?: boolean }[];
  /** Optional name shown on the tracker (e.g. "Exilis Sculpt · 4 sessions"); falls back to the system. */
  label?: string | null;
};

export type PackageTrackerRow = {
  name: string;
  /** Set when this row counts one treatment area only. */
  zone?: string | null;
  /** Gift sessions (not paid) — shown as "courtesy". */
  courtesy?: boolean;
  total: number;
  done: number;
  scheduled: number;
  /** Still to be booked: total − done − scheduled (never below 0). */
  toBook: number;
  complete: boolean;
  /** One entry per session in the package, in order — for the wave view. */
  sessions: { n: number; state: "done" | "booked" | "open"; at: string | null; zone?: string | null }[];
  /** Completed sessions in this package by treatment zone (e.g. { "legs-front": 2 }). */
  zones: Record<string, number>;
};

export function parsePackageTechnologies(raw: unknown): PackageTechnologies | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { since?: unknown; items?: unknown; label?: unknown };
  if (typeof r.since !== "string" || !Array.isArray(r.items)) return null;
  const items = r.items
    .filter((i): i is { name: string; total: number; zone?: unknown; courtesy?: unknown } => !!i && typeof i.name === "string" && typeof i.total === "number" && i.total > 0)
    .map((i) => ({
      name: i.name,
      total: Math.floor(i.total),
      ...(typeof i.zone === "string" && i.zone ? { zone: i.zone } : {}),
      ...(i.courtesy === true ? { courtesy: true } : {}),
    }));
  const label = typeof r.label === "string" && r.label.trim() ? r.label.trim() : null;
  return { since: r.since, items, ...(label ? { label } : {}) };
}

/**
 * done      = highest # recorded on a COMPLETED appointment in this package
 * scheduled = upcoming SCHEDULED appointments in this package that include it
 */
export function computePackageTracker(
  pkg: PackageTechnologies,
  appointments: { startsAt: Date | string; status: string; technologies: unknown }[],
  now: Date = new Date()
): PackageTrackerRow[] {
  const since = new Date(pkg.since + "T00:00:00").getTime();
  const inPackage = appointments.filter((a) => new Date(a.startsAt).getTime() >= since);

  return pkg.items.map(({ name, total, zone, courtesy }) => {
    const key = techKey(name);
    if (zone) return { ...zoneRow(name, total, zone, inPackage, now, !!courtesy), ...(courtesy ? { courtesy: true } : {}) };
    let done = 0;
    let scheduled = 0;
    const doneAt = new Map<number, string>();
    const doneZone = new Map<number, string | null>();
    const zones: Record<string, number> = {};
    const upcoming: { at: string; number: number | null; zone: string | null }[] = [];
    for (const a of inPackage) {
      if (!Array.isArray(a.technologies)) continue;
      const entries = (a.technologies as TechEntry[]).filter((x) => x?.name && techKey(x.name) === key);
      const at = new Date(a.startsAt).toISOString();
      // The same technology can be logged more than once in one visit
      // (e.g. Exilis front + Exilis back) — each entry is its own session.
      for (const t of entries) {
        if (a.status === "COMPLETED" && typeof t.number === "number") {
          done = Math.max(done, t.number);
          doneAt.set(t.number, at);
          doneZone.set(t.number, (t.zone as string) ?? null);
        }
        if (a.status === "COMPLETED" && typeof t.zone === "string" && t.zone) zones[t.zone] = (zones[t.zone] ?? 0) + 1;
        if (a.status === "SCHEDULED" && new Date(a.startsAt).getTime() >= now.getTime()) {
          scheduled += 1;
          upcoming.push({ at, number: typeof t.number === "number" ? t.number : null, zone: (t.zone as string) ?? null });
        }
      }
    }
    done = Math.min(done, total);
    const toBook = Math.max(total - done - scheduled, 0);
    upcoming.sort((x, y) => x.at.localeCompare(y.at));
    const sessions: PackageTrackerRow["sessions"] = Array.from({ length: total }, (_, i) => ({
      n: i + 1,
      state: i + 1 <= done ? "done" : "open",
      at: i + 1 <= done ? doneAt.get(i + 1) ?? null : null,
      zone: i + 1 <= done ? doneZone.get(i + 1) ?? null : null,
    }));
    upcoming.forEach((u, i) => {
      const n = u.number && u.number > done ? u.number : done + i + 1;
      const s = sessions[n - 1];
      if (s && s.state === "open") Object.assign(s, { state: "booked", at: u.at, zone: u.zone });
    });
    return { name, total, done, scheduled, toBook, complete: done >= total, sessions, zones };
  });
}

/**
 * A package line for one area of a technology (e.g. Exilis · legs front).
 * The # on appointments runs across the whole technology, so here each
 * matching entry is counted in date order instead: 1st front session = 1, …
 */
function zoneRow(
  name: string,
  total: number,
  zone: string,
  appointments: { startsAt: Date | string; status: string; technologies: unknown }[],
  now: Date,
  courtesyLine = false
): PackageTrackerRow {
  const key = techKey(name);
  const done: { at: string }[] = [];
  const upcoming: { at: string }[] = [];
  for (const a of appointments) {
    if (!Array.isArray(a.technologies)) continue;
    const at = new Date(a.startsAt).toISOString();
    for (const t of a.technologies as TechEntry[]) {
      // A paid line skips gift entries; a courtesy line counts them.
      // "legs" groups every legs area (front + back) for packages sold as "legs".
      const zoneMatch = t.zone === zone || (zone === "legs" && typeof t.zone === "string" && t.zone.startsWith("legs-"));
      if (!t?.name || techKey(t.name) !== key || !zoneMatch || (!!t.courtesy && !courtesyLine)) continue;
      if (a.status === "COMPLETED") done.push({ at });
      else if (a.status === "SCHEDULED" && new Date(a.startsAt).getTime() >= now.getTime()) upcoming.push({ at });
    }
  }
  done.sort((x, y) => x.at.localeCompare(y.at));
  upcoming.sort((x, y) => x.at.localeCompare(y.at));
  const d = Math.min(done.length, total);
  const sessions: PackageTrackerRow["sessions"] = Array.from({ length: total }, (_, i) => {
    if (i < d) return { n: i + 1, state: "done" as const, at: done[i].at, zone };
    const u = upcoming[i - d];
    return u ? { n: i + 1, state: "booked" as const, at: u.at, zone } : { n: i + 1, state: "open" as const, at: null, zone: null };
  });
  const scheduled = Math.min(upcoming.length, total - d);
  return { name, zone, total, done: d, scheduled, toBook: Math.max(total - d - scheduled, 0), complete: d >= total, sessions, zones: { [zone]: d } };
}
