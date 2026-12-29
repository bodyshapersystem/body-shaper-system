/**
 * Standalone visits that are NOT package sessions: the Body Blueprint™ evaluation and
 * Spray Tan by BSS. They are booked and shown like any appointment, but never consume or
 * count toward a client's package sessions (unless a treatment is done in the same visit,
 * in which case the appointment is titled and counted as a normal session).
 */
export type VisitService = { name: string; minutes: number; label: string; durations: number[] };

export const VISIT_SERVICES: VisitService[] = [
  { name: "Body Blueprint™", minutes: 30, label: "evaluation · 15–30 min", durations: [15, 20, 30] },
  { name: "Spray Tan by BSS", minutes: 30, label: "spray tan · 30 min", durations: [15, 30, 45] },
];

const norm = (s: string) => s.replace(/[™®]/g, "").trim().toLowerCase();
export function visitService(name: string): VisitService | undefined {
  return VISIT_SERVICES.find((s) => norm(s.name) === norm(name));
}

const SERVICE_TITLES: Record<string, string> = {
  "Body Blueprint™": "Body Blueprint™ Evaluation",
  "Spray Tan by BSS": "Spray Tan by BSS",
};

/** Title when a visit contains only these services; null when it is a treatment session. */
export function serviceVisitTitle(names: string[]): string | null {
  if (names.length === 0 || names.some((n) => !visitService(n))) return null;
  return VISIT_SERVICES.filter((s) => names.some((n) => visitService(n) === s)).map((s) => SERVICE_TITLES[s.name]).join(" + ");
}

export const SERVICE_VISIT_TITLES = [
  "Body Blueprint™ Evaluation",
  "Spray Tan by BSS",
  "Body Blueprint™ Evaluation + Spray Tan by BSS",
  "Body Blueprint™ Consultation", // booked online with the deposit
];
export function isServiceVisit(a: { title: string }): boolean {
  return SERVICE_VISIT_TITLES.includes(a.title);
}

/** Spread into a Prisma Appointment `where` to count package sessions only. */
export const SESSIONS_ONLY = { title: { notIn: SERVICE_VISIT_TITLES } };
