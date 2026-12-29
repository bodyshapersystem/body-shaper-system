"use client";

import { useState, type ReactNode, type CSSProperties } from "react";
import Link from "next/link";
import AppointmentAddress from "@/components/hub/AppointmentAddress";
import EditAppointmentTime from "@/components/hub/EditAppointmentTime";

/**
 * Dashboard appointment chip/row: tapping it opens a small panel with "edit appointment"
 * (in-place date/time fix, not a reschedule) and a link to the client.
 */
export default function AppointmentQuickEdit({
  appointmentId,
  clientId,
  clientName,
  startsAt,
  timeLabel,
  canEdit,
  address,
  city,
  locationType,
  className,
  buttonStyle,
  children,
}: {
  appointmentId: string;
  clientId: string;
  clientName: string;
  startsAt: string;
  timeLabel: string;
  canEdit: boolean;
  address: string | null;
  city: string | null;
  locationType: "HOME" | "STUDIO";
  className?: string;
  buttonStyle?: CSSProperties;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const close = () => { setOpen(false); setEditing(false); };
  const date = new Date(startsAt).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} style={{ border: 0, textAlign: "left", cursor: "pointer", font: "inherit", width: "100%", ...buttonStyle }}>
        {children}
      </button>
      {open && (
        <div className="apd-overlay" onClick={close}>
          <div className="apd-panel apd-panel-marble" onClick={(e) => e.stopPropagation()}>
            <div className="apd-time-row">
              <span className="apd-time-range">{timeLabel}</span>
              <button type="button" className="apd-close" onClick={close} aria-label="Close">×</button>
            </div>
            <h3 className="apd-name" style={{ marginBottom: 6 }}>{clientName}</h3>
            <p className="apd-contact-line" style={{ marginBottom: 20 }}>{date}</p>
            <div style={{ marginBottom: 18 }}>
              <AppointmentAddress clientId={clientId} address={address} city={city} locationType={locationType} canEdit={canEdit} />
            </div>
            <div className="apd-actions">
              {canEdit && (
                <button type="button" className="apd-btn-primary" onClick={() => setEditing((v) => !v)} style={{ border: 0, cursor: "pointer" }}>
                  edit appointment
                </button>
              )}
              {editing && <EditAppointmentTime appointmentId={appointmentId} startsAt={startsAt} onDone={close} />}
              <Link href={`/hub/clients/${clientId}`} className="apd-btn-secondary">view client</Link>
              <Link href="/hub/appointments" className="apd-btn-secondary">open calendar</Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
