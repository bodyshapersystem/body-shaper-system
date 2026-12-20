"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { editAppointmentTime } from "@/app/(hub)/hub/(protected)/appointments/actions";

/** yyyy-MM-ddTHH:mm in the browser's local time, for <input type="datetime-local">. */
function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Correct the date/time of an appointment in place (owner's own mistake). Not a reschedule:
 * no grey cancelled copy, no reschedule count, no email to the client.
 */
export default function EditAppointmentTime({
  appointmentId,
  startsAt,
  onDone,
}: {
  appointmentId: string;
  startsAt: string;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [value, setValue] = useState(toLocalInput(startsAt));
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function save() {
    if (!value) return;
    setError("");
    startTransition(async () => {
      const r = await editAppointmentTime(appointmentId, new Date(value).toISOString());
      if ("error" in r && r.error) return setError(r.error);
      router.refresh();
      onDone?.();
    });
  }

  return (
    <div className="apd-choice">
      <p className="apd-choice-q">new date &amp; time</p>
      <input type="datetime-local" value={value} onChange={(e) => setValue(e.target.value)} className="sched-select" />
      <p style={{ margin: 0, opacity: 0.8 }}>
        Fixes the same appointment — it doesn&apos;t count as a reschedule, no grey copy is left behind and the client isn&apos;t emailed.
      </p>
      {error && <p className="apd-choice-warn">{error}</p>}
      <button type="button" className="sched-cta" onClick={save} disabled={isPending || !value}>
        {isPending ? "Saving…" : "Save changes"}
      </button>
    </div>
  );
}
