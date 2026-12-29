"use client";

import { useState, useTransition, useMemo } from "react";
import { useRouter } from "next/navigation";
import { createAppointment, getClientSessionContext, getClientAppointmentHistory, getClientTechNumberSuggestions, getClientPackageTracker } from "./actions";
import PackageTracker from "./PackageTracker";
import { techKey, formatTechList } from "@/lib/tech-count";
import { zonesFor, zoneShort } from "@/lib/tech-zones";
import { TECHNOLOGIES } from "@/lib/technologies";
import { VISIT_SERVICES, serviceVisitTitle, visitService } from "@/lib/visit-services";
import MiniCalendar from "./MiniCalendar";
import ClientAppointmentHistoryCalendar from "./ClientAppointmentHistoryCalendar";

type ClientOption = { id: string; firstName: string; lastName: string };

type SessionContext = {
  firstName: string;
  lastName: string;
  system: string | null;
  currentSession: number;
  totalSessions: number | null;
  progressPercent: number | null;
  specialistName: string;
  durationMinutes: number;
};

/**
 * A technology selected for this session. Deliberately structured so
 * each entry can gain per-technology fields later (body area, custom
 * duration override, intensity, technology-specific settings, notes)
 * without redesigning this component or migrating the database again
 * — Appointment.technologies is already a JSON array of these
 * objects, so new optional fields just start appearing in new rows.
 */
type TechSelection = {
  name: string;
  minutes: number;
  /** Specialist's running count for this technology ("Exilis #3"). */
  number?: number;
  /** Treatment zone (lib/tech-zones), e.g. "legs-front", "glutes". */
  zone?: string;
  bodyArea?: string;
  intensity?: string;
  notes?: string;
};

// shared list — see lib/technologies.ts

const TIME_SLOTS = [
  "08:00", "08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "11:30",
  "12:00", "12:30", "13:00", "13:30", "14:00", "14:30", "15:00", "15:30",
  "16:00", "16:30", "17:00", "17:30", "18:00", "18:30", "19:00", "19:30",
  "20:00", "20:30", "21:00",
];

function fmtTime(t: string) {
  const [h, m] = t.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m.toString().padStart(2, "0")} ${period}`;
}

function dateKey(d: Date) {
  return d.toISOString().slice(0, 10);
}

type Step = 1 | 2 | 3 | 4;

export default function AppointmentScheduler({
  clients,
  initialDate,
  initialTime,
}: {
  clients: ClientOption[];
  initialDate?: string;
  initialTime?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [step, setStep] = useState<Step>(1);

  /** "systems" = package session (technologies, counts…); otherwise the name of a standalone visit. */
  const [visitType, setVisitType] = useState<string | null>(null);
  const service = visitType ? visitService(visitType) : undefined;
  const serviceSelection = (name: string | null): TechSelection[] => {
    const s = name ? visitService(name) : undefined;
    return s ? [{ name: s.name, minutes: s.minutes }] : [];
  };

  function chooseVisitType(type: string) {
    if (type === visitType) return;
    setVisitType(type);
    setSelectedTechs(serviceSelection(type));
    setError("");
    // Evaluations and spray tans have no session setup: go straight to date and time.
    setStep(visitService(type) || initialDate ? 3 : 1);
  }

  const [clientId, setClientId] = useState("");
  const [context, setContext] = useState<SessionContext | null>(null);
  const [appointmentHistory, setAppointmentHistory] = useState<
    { id: string; title: string; startsAt: string; status: string; technologies: { name: string; minutes: number; number?: number; bodyArea?: string }[] | null }[]
  >([]);
  const [loadingContext, setLoadingContext] = useState(false);
  const [systemOverride, setSystemOverride] = useState("");
  const [sessionOverride, setSessionOverride] = useState<number | "">("");

  const [selectedTechs, setSelectedTechs] = useState<TechSelection[]>([]);
  const [techSuggestions, setTechSuggestions] = useState<Record<string, number>>({});
  const [tracker, setTracker] = useState<Awaited<ReturnType<typeof getClientPackageTracker>>>(null);

  function refreshTracker(id: string) {
    startTransition(async () => setTracker(await getClientPackageTracker(id)));
  }
  const [notes, setNotes] = useState("");
  const [locationType, setLocationType] = useState<"HOME" | "STUDIO">("HOME");

  const today = useMemo(() => new Date(), []);
  const tomorrow = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d;
  }, []);
  // A slot clicked directly on the calendar (initialDate/initialTime) always
  // wins over the today/tomorrow shortcuts, since the whole point is that
  // the date+time are already decided by which cell was clicked.
  const [dateMode, setDateMode] = useState<"today" | "tomorrow" | "custom">(initialDate ? "custom" : "today");
  const [customDate, setCustomDate] = useState(initialDate ?? dateKey(today));
  const [time, setTime] = useState<string | null>(initialTime ?? null);

  const [error, setError] = useState("");
  const [scheduled, setScheduled] = useState<{ clientId: string } | null>(null);

  function handleClientChange(id: string) {
    setClientId(id);
    setContext(null);
    setAppointmentHistory([]);
    setSystemOverride("");
    setSessionOverride("");
    setTechSuggestions({});
    setTracker(null);
    setSelectedTechs(serviceSelection(visitType));
    if (!id) return;
    setLoadingContext(true);
    startTransition(async () => {
      const [ctx, history, suggestions, pkgTracker] = await Promise.all([
        getClientSessionContext(id),
        getClientAppointmentHistory(id),
        getClientTechNumberSuggestions(id),
        getClientPackageTracker(id),
      ]);
      setTracker(pkgTracker);
      setContext(ctx);
      setTechSuggestions(suggestions);
      setAppointmentHistory(history);
      setLoadingContext(false);
      // Slot was clicked directly on the calendar — date/time are already
      // decided, so skip straight past both "Continue" clicks and show
      // the tech + date/time sections together.
      if (initialDate) setStep(3);
    });
  }

  function toggleTech(tech: { name: string; minutes: number }) {
    setSelectedTechs((prev) =>
      prev.some((t) => t.name === tech.name)
        ? prev.filter((t) => t.name !== tech.name)
        : [...prev, { name: tech.name, minutes: tech.minutes, number: techSuggestions[techKey(tech.name)] }]
    );
  }

  function setTechZone(name: string, zone: string) {
    setSelectedTechs((prev) => prev.map((t) => (t.name === name ? { ...t, zone: t.zone === zone ? undefined : zone } : t)));
  }

  function setTechMinutes(name: string, minutes: number) {
    setSelectedTechs((prev) => prev.map((t) => (t.name === name ? { ...t, minutes } : t)));
  }

  function setTechNumber(name: string, value: string) {
    const n = value === "" ? undefined : Math.max(1, Math.floor(Number(value)));
    setSelectedTechs((prev) => prev.map((t) => (t.name === name ? { ...t, number: n } : t)));
  }

  const estimatedDuration = selectedTechs.reduce((sum, t) => sum + t.minutes, 0);

  const effectiveSystem = systemOverride.trim() || context?.system || null;
  const effectiveSession = sessionOverride !== "" ? sessionOverride : context?.currentSession ?? 1;

  /** Set when the visit is only an evaluation and/or spray tan — not a package session. */
  const serviceTitle = serviceVisitTitle(selectedTechs.map((t) => t.name));

  function selectedDate(): Date {
    if (dateMode === "today") return today;
    if (dateMode === "tomorrow") return tomorrow;
    return new Date(customDate + "T00:00:00");
  }

  function handleSchedule() {
    setError("");
    if (!clientId) {
      setError("Select a client first.");
      return;
    }
    if (!time) {
      setError("Choose a time for this session.");
      return;
    }

    const [h, m] = time.split(":").map(Number);
    const startsAt = selectedDate();
    startsAt.setHours(h, m, 0, 0);

    const title = serviceTitle ? serviceTitle : effectiveSystem ? `Session ${effectiveSession} — ${effectiveSystem}` : `Session ${effectiveSession}`;

    const formData = new FormData();
    formData.set("clientId", clientId);
    formData.set("title", title);
    formData.set("startsAt", startsAt.toISOString());
    formData.set("locationType", locationType);
    if (notes) formData.set("notes", notes);
    if (selectedTechs.length > 0) formData.set("technologies", JSON.stringify(selectedTechs));    if (estimatedDuration > 0) formData.set("estimatedMinutes", String(estimatedDuration));

    startTransition(async () => {
      const result = await createAppointment(formData);
      if (result?.error) {
        setError(result.error);
        return;
      }
      setScheduled({ clientId });
      router.refresh();
    });
  }

  function resetAll() {
    setScheduled(null);
    setVisitType(null);
    setStep(1);
    setClientId("");
    setContext(null);
    setSystemOverride("");
    setSessionOverride("");
    setSelectedTechs([]);
    setNotes("");
    setTime(null);
    setDateMode("today");
  }

  // ---------- Step 4: Confirmation ----------
  if (scheduled) {
    return (
      <div className="sched-success">
        <span className="sched-success-check">✓</span>
        <h3>{serviceTitle ? "Appointment Scheduled" : "Session Scheduled"}</h3>
        <p>{serviceTitle ?? `Session ${effectiveSession}`} has been successfully scheduled.</p>
        <div className="sched-confirm-details">
          <div>
            <span>Client</span>
            <strong>
              {context?.firstName} {context?.lastName}
            </strong>
          </div>
          <div>
            <span>Date</span>
            <strong>{selectedDate().toLocaleDateString()}</strong>
          </div>
          <div>
            <span>Time</span>
            <strong>{time ? fmtTime(time) : "—"}</strong>
          </div>
          <div>
            <span>Est. Duration</span>
            <strong>{estimatedDuration || context?.durationMinutes || 75} min</strong>
          </div>
          {!serviceTitle && selectedTechs.length > 0 && (
            <div>
              <span>Technologies</span>
              <strong>{selectedTechs.map((t) => `${formatTechList([t])}${t.zone ? ` (${zoneShort(t.name, t.zone)})` : ""}`).join(" + ")}</strong>
            </div>
          )}
        </div>
        <div className="sched-success-actions">
          <a href={`/hub/clients/${scheduled.clientId}?tab=blueprint`} className="sched-cta">
            View Appointment →
          </a>
          <button type="button" className="sched-secondary-btn" onClick={resetAll}>
            Schedule Another
          </button>
          <a href="/hub/dashboard" className="sched-text-link">
            Return to Dashboard
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="sched-form">
      {initialDate && (
        <div className="sched-prefill-banner">
          Scheduling for{" "}
          <strong>
            {new Date(initialDate + "T00:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
            {initialTime ? ` at ${fmtTime(initialTime)}` : ""}
          </strong>{" "}
          — just pick the client below.
        </div>
      )}
      {/* ---------- What is being booked ---------- */}
      <div className="sched-section">
        <span className="sched-label" id="visit-type-label">What are you booking?</span>
        <div className="sched-visit-types" role="group" aria-labelledby="visit-type-label">
          {[{ key: "systems", name: "Systems", label: "package sessions and technologies" }, ...VISIT_SERVICES.map((s) => ({ key: s.name, name: s.name, label: s.label }))].map((o) => (
            <button key={o.key} type="button" aria-pressed={visitType === o.key} className={visitType === o.key ? "sched-visit-type on" : "sched-visit-type"} onClick={() => chooseVisitType(o.key)}>
              <strong>{o.name}</strong>
              <span>{o.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ---------- Step 1: Client + Summary ---------- */}
      {visitType && <div className="sched-section">
        <label className="sched-label" htmlFor="client-select">
          Client
        </label>
        <select id="client-select" value={clientId} onChange={(e) => handleClientChange(e.target.value)} className="sched-select">
          <option value="">Select client…</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.firstName} {c.lastName}
            </option>
          ))}
        </select>
      </div>}

      {loadingContext && <p className="sched-loading">Loading client summary…</p>}

      {context && !service && (
        <div className="sched-summary-card">
          <h3>
            {context.firstName} {context.lastName}
          </h3>
          <input
            type="text"
            value={systemOverride}
            onChange={(e) => setSystemOverride(e.target.value)}
            placeholder={context.system ?? "Enter system (e.g. ExiLipo Signature™)"}
            className="sched-inline-input sched-system-input"
          />
          <p className="sched-session-line">
            Session{" "}
            <input
              type="number"
              min={1}
              value={sessionOverride === "" ? context.currentSession : sessionOverride}
              onChange={(e) => setSessionOverride(e.target.value === "" ? "" : Number(e.target.value))}
              className="sched-inline-input sched-session-input"
            />{" "}
            {context.totalSessions !== null ? `of ${context.totalSessions}` : "· plan not set yet"}
          </p>
          {context.totalSessions !== null && (
            <>
              <div className="sched-progress-track">
                <div className="sched-progress-fill" style={{ width: `${Math.min(context.progressPercent ?? 0, 100)}%` }} />
              </div>
              <p className="sched-progress-label">{context.progressPercent}% Complete</p>
            </>
          )}
          <p className="dtj-field-label" style={{ marginTop: 14 }}>appointment history</p>
          <ClientAppointmentHistoryCalendar appointments={appointmentHistory} />
          <div className="sched-summary-meta">
            <div>
              <span>Specialist</span>
              <strong>{context.specialistName}</strong>
            </div>
            <div>
              <span>Estimated Duration</span>
              <strong>{estimatedDuration || context.durationMinutes} min</strong>
            </div>
          </div>
        </div>
      )}

      {context && !service && tracker && (
        <PackageTracker
          key={tracker.assessmentId + JSON.stringify(tracker.pkg)}
          data={tracker}
          technologyOptions={TECHNOLOGIES.map((t) => t.name)}
          onSaved={() => refreshTracker(clientId)}
        />
      )}

      {context && !service && step === 1 && (
        <button type="button" className="sched-cta sched-cta-block" onClick={() => setStep(2)}>
          Continue to Session Setup →
        </button>
      )}

      {/* ---------- Step 2: Today's Tech (technologies + duration + session notes, all in one operational section) ---------- */}
      {context && step >= 2 && (
        <>
          <div className="sched-section">
            {service && (
              <>
                <h4 className="sched-subheading">{service.name}</h4>
                <p className="sched-hint">Doesn&apos;t use a session from the client&apos;s package. Choose how long it takes.</p>
                <div className="zone-chips" style={{ paddingLeft: 0, marginBottom: 18 }} role="group" aria-label="Duration">
                  {service.durations.map((m) => (
                    <button key={m} type="button" aria-pressed={estimatedDuration === m} className={estimatedDuration === m ? "zone-chip on" : "zone-chip"} onClick={() => setTechMinutes(service.name, m)}>
                      {m} min
                    </button>
                  ))}
                </div>
              </>
            )}
            {!service && <><h4 className="sched-subheading">Today's Tech</h4>
            <p className="sched-hint">Select every technology included in today's visit. The # is that technology's count in the current package — suggested from the last visit, edit it if needed (e.g. 1 for a new package).</p>
            <ul className="sched-tech-list">
              {TECHNOLOGIES.map((tech) => {
                const selected = selectedTechs.find((t) => t.name === tech.name);
                const zones = zonesFor(tech.name);
                return (
                  <li key={tech.name} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <label className="sched-tech-row" style={{ flex: 1 }}>
                      <input type="checkbox" checked={!!selected} onChange={() => toggleTech(tech)} className="sched-checkbox" />
                      <span className="sched-tech-name">{tech.name}</span>
                      <span className="sched-tech-time">{tech.label}</span>
                    </label>
                    {selected && (
                      <label className="sched-tech-number" title="Count for this technology in the current package">
                        #
                        <input
                          type="number"
                          min={1}
                          inputMode="numeric"
                          value={selected.number ?? ""}
                          onChange={(e) => setTechNumber(tech.name, e.target.value)}
                          placeholder="—"
                          className="sched-inline-input"
                          style={{ width: 52, marginLeft: 4, textAlign: "center" }}
                          aria-label={`${tech.name} count`}
                        />
                      </label>
                    )}
                    {selected && zones.length > 0 && (
                      <div className="zone-chips" role="group" aria-label={`${tech.name} zone`}>
                        {zones.map((z) => (
                          <button key={z.key} type="button" className={selected.zone === z.key ? "zone-chip on" : "zone-chip"} onClick={() => setTechZone(tech.name, z.key)}>
                            {z.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="sched-duration-summary">
              <span>Estimated Duration</span>
              <strong>{estimatedDuration || 0} min</strong>
              <span className="sched-tech-count">{selectedTechs.length} selected</span>
            </div></>}
            <label className="sched-label">Location</label>
            <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
              <button
                type="button"
                className={locationType === "HOME" ? "sched-cta" : "sched-secondary-btn"}
                onClick={() => setLocationType("HOME")}
              >
                🏡 At Client's Home
              </button>
              <button
                type="button"
                className={locationType === "STUDIO" ? "sched-cta" : "sched-secondary-btn"}
                onClick={() => setLocationType("STUDIO")}
              >
                🏢 Studio Location
              </button>
            </div>
            <label className="sched-label sched-notes-label" htmlFor="session-notes">
              {service ? "Notes (optional)" : "Session Notes (optional)"}
            </label>
            <textarea
              id="session-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className="sched-textarea"
              placeholder={service ? "Add relevant notes about this visit…" : "Add relevant notes about today's session…"}
            />
          </div>

          {step === 2 && (
            <button type="button" className="sched-cta sched-cta-block" onClick={() => setStep(3)}>
              Continue to Schedule →
            </button>
          )}
        </>
      )}

      {/* ---------- Step 3: Date + Time ---------- */}
      {context && step >= 3 && (
        <>
          <div className="sched-section">
            <h4 className="sched-subheading">Date</h4>
            <div className="sched-date-pills">
              <button type="button" className={dateMode === "today" ? "sched-pill active" : "sched-pill"} onClick={() => setDateMode("today")}>
                Today
              </button>
              <button type="button" className={dateMode === "tomorrow" ? "sched-pill active" : "sched-pill"} onClick={() => setDateMode("tomorrow")}>
                Tomorrow
              </button>
              <button type="button" className={dateMode === "custom" ? "sched-pill active" : "sched-pill"} onClick={() => setDateMode("custom")}>
                Choose another date
              </button>
            </div>
            {dateMode === "custom" && (
              <MiniCalendar value={customDate} onChange={setCustomDate} />
            )}
          </div>

          <div className="sched-section">
            <h4 className="sched-subheading">Time</h4>
            <div className="sched-time-chips">
              {TIME_SLOTS.map((t) => (
                <button key={t} type="button" className={time === t ? "sched-chip active" : "sched-chip"} onClick={() => setTime(t)}>
                  {fmtTime(t)}
                </button>
              ))}
            </div>
          </div>

          {(() => {
            if (!time) return null;
            const [h, m] = time.split(":").map(Number);
            const combined = selectedDate();
            combined.setHours(h, m, 0, 0);
            const isPastSelection = combined.getTime() < Date.now();
            if (!isPastSelection) return null;
            return (
              <div className="sched-backdated-notice">
                This date/time is in the past — logging this as a completed session. No confirmation email will be sent to the client.
              </div>
            );
          })()}

          {error && <p className="sched-error">{error}</p>}

          <button type="button" className="sched-cta sched-cta-block" disabled={isPending} onClick={handleSchedule}>
            {isPending ? "Scheduling…" : serviceTitle ? "Confirm & Schedule →" : "Confirm & Schedule Session →"}
          </button>
        </>
      )}
    </div>
  );
}
