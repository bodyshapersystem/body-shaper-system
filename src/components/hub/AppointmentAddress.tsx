"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setClientAddress } from "@/app/(hub)/hub/(protected)/appointments/actions";

/**
 * Client address inside an appointment panel (Hub only). Tapping the address opens Waze;
 * Google Maps is one tap away beside it. When no address is on file it can be typed right here
 * and is saved to the client's profile for every future appointment.
 */
export default function AppointmentAddress({
  clientId,
  address,
  city,
  locationType,
  canEdit,
}: {
  clientId: string;
  address: string | null;
  city: string | null;
  locationType: "HOME" | "STUDIO";
  canEdit: boolean;
}) {
  const router = useRouter();
  const [current, setCurrent] = useState(address?.trim() ?? "");
  const [draft, setDraft] = useState(current);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  if (locationType === "STUDIO") {
    return <div className="apd-detail-row"><span>address</span><strong>Studio location</strong></div>;
  }

  const town = city?.trim() ?? "";
  const query = encodeURIComponent(town && !current.toLowerCase().includes(town.toLowerCase()) ? `${current}, ${town}, FL` : current);
  const waze = `https://waze.com/ul?q=${query}&navigate=yes`;
  const google = `https://www.google.com/maps/dir/?api=1&destination=${query}&travelmode=driving`;

  function save() {
    setError("");
    startTransition(async () => {
      const r = await setClientAddress(clientId, draft);
      if (r.error) return setError(r.error);
      setCurrent(draft.trim());
      setEditing(false);
      router.refresh();
    });
  }

  return (
    <div className="apd-address">
      <span className="apd-address-label">address</span>
      {current && !editing && (
        <>
          <a href={waze} target="_blank" rel="noopener noreferrer" className="apd-address-link">{current}</a>
          <div className="apd-address-actions">
            <a href={waze} target="_blank" rel="noopener noreferrer" className="apd-btn-secondary">open in Waze</a>
            <a href={google} target="_blank" rel="noopener noreferrer" className="apd-btn-secondary">Google Maps</a>
          </div>
        </>
      )}
      {!current && !editing && <p className="apd-address-empty">No address on file.</p>}
      {canEdit && !editing && (
        <button type="button" className="apd-address-edit" onClick={() => { setDraft(current); setEditing(true); }}>
          {current ? "edit address" : "add address"}
        </button>
      )}
      {editing && (
        <form className="apd-choice" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <input value={draft} onChange={(e) => setDraft(e.target.value)} className="sched-select" placeholder="street, unit, city, zip" aria-label="Client address" autoComplete="off" />
          <button type="submit" className="sched-cta" disabled={isPending || !draft.trim()}>{isPending ? "saving…" : "save address"}</button>
          <button type="button" className="apd-address-edit" onClick={() => setEditing(false)}>cancel</button>
          {error && <p className="apd-choice-warn">{error}</p>}
        </form>
      )}
    </div>
  );
}
