"use client";

import { useState, useTransition } from "react";
import { scheduleLetter, sendLetterTest, sendWelcomeLetter } from "./actions";

type Row = { id: string; name: string; greeting: string; email: string; selected: boolean; done: boolean };

export default function LetterSender({ clients, welcome, onlyWelcome = false }: { clients: Row[]; onlyWelcome?: boolean; welcome: { name: string; email: string; done: boolean } | null }) {
  const [rows, setRows] = useState(clients);
  const [address, setAddress] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [welcomeDone, setWelcomeDone] = useState(welcome?.done ?? false);
  const [welcomeConfirm, setWelcomeConfirm] = useState(false);
  const [welcomeMsg, setWelcomeMsg] = useState<{ ok?: string; error?: string }>({});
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

  function sendWelcome(test: boolean) {
    start(async () => {
      const r = await sendWelcomeLetter(address, test);
      setWelcomeMsg(r);
      if (!test) {
        setWelcomeConfirm(false);
        if (r.ok) setWelcomeDone(true);
      }
    });
  }

  return (
    <div style={{ maxWidth: 640 }}>
      {!onlyWelcome && <div className="sched-section">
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
      </div>}

      <div className="sched-section">
        <label className="sched-label" htmlFor="letter-address">Dirección postal del negocio (sale al final del correo)</label>
        <input id="letter-address" className="sched-select" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="calle o P.O. Box, ciudad, FL, zip" />
      </div>

      {!onlyWelcome && <div style={{ display: "grid", gap: 10 }}>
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
      </div>}

      {welcome && (
        <div className="sched-section" style={{ marginTop: 40, display: "grid", gap: 10 }}>
          <h2 style={{ margin: 0, fontFamily: "var(--serif)", fontWeight: 500, fontSize: 28 }}>carta de bienvenida</h2>
          <p style={{ margin: 0 }}>
            {welcome.name} · {welcome.email}
            <br />
            {welcomeDone ? "Ya se le envió." : "Envíala después de la primera visita. Usa la dirección postal de arriba."}
          </p>
          {!welcomeDone && (
            <>
              <button type="button" className="sched-secondary-btn" disabled={busy} onClick={() => sendWelcome(true)}>Mandarme una prueba</button>
              {!welcomeConfirm ? (
                <button type="button" className="sched-cta sched-cta-block" disabled={busy || address.trim().length < 8} onClick={() => setWelcomeConfirm(true)}>Enviar carta de bienvenida</button>
              ) : (
                <>
                  <button type="button" className="sched-cta sched-cta-block" disabled={busy} onClick={() => sendWelcome(false)}>{busy ? "enviando…" : "Sí, enviar ahora"}</button>
                  <button type="button" className="sched-secondary-btn" disabled={busy} onClick={() => setWelcomeConfirm(false)}>Volver</button>
                </>
              )}
            </>
          )}
          {welcomeMsg.ok && <p role="status">{welcomeMsg.ok}</p>}
          {welcomeMsg.error && <p role="alert" className="sched-error">{welcomeMsg.error}</p>}
        </div>
      )}
    </div>
  );
}
