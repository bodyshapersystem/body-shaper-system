/** Year-end Sculpt Signature™ offer linked from the December 2026 client email. Paid in full only. */
export const YEAR_END_SYSTEMS = [
  { key: "exilis-6", name: "6 Exilis", sessions: 6, cents: 102000 },
  { key: "exilis-8", name: "8 Exilis", sessions: 8, cents: 135000 },
  { key: "ems-10", name: "10 EMS", sessions: 10, cents: 152000 },
  { key: "exilis-6-ems-6", name: "6 Exilis + 6 EMS", sessions: 12, cents: 215400 },
  { key: "exilis-8-ems-8", name: "8 Exilis + 8 EMS", sessions: 16, cents: 287200 },
] as const;

/** December 31, 2026, 11:59:59 PM Miami time. */
export const YEAR_END_ENDS_AT = new Date("2027-01-01T04:59:59.999Z");
export const yearEndOpen = (now: Date = new Date()) => now.getTime() <= YEAR_END_ENDS_AT.getTime();
