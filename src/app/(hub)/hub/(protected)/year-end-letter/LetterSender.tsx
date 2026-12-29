"use client";

import { useState, useTransition } from "react";
import { scheduleLetter, sendLetterTest } from "./actions";

type Row = { id: string; name: string; greeting: string; email: string; selected: boolean; done: boolean };

export default function LetterSender({ clients }: { clients: Row[] }) {
  const [rows, setRows] = useState(clients);
  const [address, setAddress] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [busy, start] = useTransition();
  const patch = (id: string, p: Partial<Row>) => setRows((all) => all.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const chosen = rows.filter((r) => r.selected && !r.done);

  function schedule() {
    start(async () => {
      const r = await scheduleLetter(address, chosen.map((c) => c.id));
      setMsg(r);
      setConfirming(false);
      if (r.ok) setRows((all) => all.map((x) => (chosen.some((c) => c.id === x.id) ? { ...x, done: true } : x)));
    });
  }

  return (
    <div style={{ maxWidth: 640 }}>
      <div className="sched-section">
        <span className="sched-label">Quién lo recibe</span>
        <ul className="sched-tech-list">
          {rows.map((r) => (
            <li key={r.id} style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <label className="sched-tech-row" style={{ flex: "1 1 220px", minWidth: 0 }}>
                <input type="checkbox" className="sched-checkbox" checked={r.selected && !r.done} disabled={r.done} onChange={(e) => patch(r.id, { selected: e.target.checked })} />
                <span className="sched-tech-name" style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                  {r.name}
                  <small style={{ display: "block", opacity: 0.7 }}>{r.done ? "ya programado o enviado" : `Hola, ${r.greeting} · ${r.email}`}</small>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </div>

      <div className="sched-section">
        <label className="sched-label" htmlFor="letter-address">Dirección postal del negocio (sale al final del correo)</label>
        <input id="letter-address" className="sched-select" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="calle o P.O. Box, ciudad, FL, zip" />
      </div>

      <div style={{ display: "grid", gap: 10 }}>
        <button type="button" className="sched-secondary-btn" disabled={busy} onClick={() => start(async () => setMsg(await sendLetterTest(address)))}>
          {busy ? "enviando…" : "Mandarme una prueba"}
        </button>
        {!confirming ? (
          <button type="button" className="sched-cta sched-cta-block" disabled={busy || !chosen.length || address.trim().length < 8} onClick={() => setConfirming(true)}>
            Programar para el 29 de diciembre, 10:00 am
          </button>
        ) : (
          <>
            <p style={{ margin: 0 }}>Se envía a {chosen.length}: {chosen.map((c) => c.greeting).join(", ")}. Si ya pasaron las 10:00 am, sale de inmediato.</p>
            <button type="button" className="sched-cta sched-cta-block" disabled={busy} onClick={schedule}>{busy ? "programando…" : `Sí, programar para ${chosen.length}`}</button>
            <button type="button" className="sched-secondary-btn" disabled={busy} onClick={() => setConfirming(false)}>Volver</button>
          </>
        )}
        {msg.ok && <p role="status">{msg.ok}</p>}
        {msg.error && <p role="alert" className="sched-error">{msg.error}</p>}
      </div>
    </div>
  );
}
