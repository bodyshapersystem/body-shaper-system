"use client";

import { useState } from "react";
import { WHATSAPP_URL } from "@/lib/nav";
import { CARD_FEE_LABEL, ZELLE_EMAIL, cardFeeCents } from "@/lib/proposals/types";
import { YEAR_END_SYSTEMS } from "@/lib/year-end-offer";
import s from "./picker.module.css";

const usd = (c: number) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: c % 100 ? 2 : 0 })}`;

const COPY = {
  es: {
    title: <>Tu transformación<br /><em>empieza en enero.</em></>,
    lede: "Elige tu sistema ahora y en enero empezamos.",
    until: "Disponible hasta el 31 de diciembre",
    pick: "Elige tu sistema", sessions: "sesiones", pay: "¿Cómo quieres pagar?",
    zelle: "Zelle", zelleNote: "Sin cargo adicional", card: "Tarjeta", cardNote: `Con cargo de ${CARD_FEE_LABEL}`,
    total: "Total", full: "Pago completo", fee: "cargo por tarjeta", sendTo: "Envía tu Zelle a", copy: "Copiar", copied: "Copiado",
    linkNote: "Emmy te envía el link de pago por WhatsApp.",
    cta: "Enviar a Emmy por WhatsApp", needSystem: "Elige tu sistema para continuar", needPay: "Elige cómo quieres pagar",
    note: "Se abre WhatsApp con tu mensaje listo. Solo tienes que enviarlo. Tu primera sesión debe ser a más tardar el 25 de enero de 2027.",
    ended: "Este especial terminó el 31 de diciembre.", ask: "Escríbele a Emmy", askMsg: "Hola Emmy, me interesa comenzar un nuevo sistema.",
    msg: (name: string, zelle: boolean, price: string, total: string) =>
      `Hola Emmy, me interesa comenzar un nuevo sistema: Sculpt Signature™ ${name} (${price}).\n\n` +
      (zelle ? `Haré el pago completo por Zelle: ${total}. Te mando el comprobante.` : `Quiero pagar completo con tarjeta: ${total}, con el cargo de ${CARD_FEE_LABEL} incluido. ¿Me envías el link de pago?`),
  },
  en: {
    title: <>Your transformation<br /><em>begins in January.</em></>,
    lede: "Choose your system now and we begin in January.",
    until: "Available through December 31st",
    pick: "Choose your system", sessions: "sessions", pay: "How would you like to pay?",
    zelle: "Zelle", zelleNote: "No additional fee", card: "Card", cardNote: `With a ${CARD_FEE_LABEL} fee`,
    total: "Total", full: "Paid in full", fee: "card fee", sendTo: "Send your Zelle to", copy: "Copy", copied: "Copied",
    linkNote: "Emmy will send you the payment link on WhatsApp.",
    cta: "Send to Emmy on WhatsApp", needSystem: "Choose your system to continue", needPay: "Choose how you'd like to pay",
    note: "WhatsApp opens with your message ready. All you do is send it. Your first session must take place by January 25, 2027.",
    ended: "This special ended on December 31st.", ask: "Message Emmy", askMsg: "Hi Emmy, I'm interested in starting a new system.",
    msg: (name: string, zelle: boolean, price: string, total: string) =>
      `Hi Emmy, I'm interested in starting a new system: Sculpt Signature™ ${name} (${price}).\n\n` +
      (zelle ? `I'll pay in full by Zelle: ${total}. I'll send you the receipt.` : `I'd like to pay in full by card: ${total}, including the ${CARD_FEE_LABEL} fee. Could you send me the payment link?`),
  },
};

export default function SystemPicker({ lang, open }: { lang: "es" | "en"; open: boolean }) {
  const t = COPY[lang];
  const [key, setKey] = useState<string | null>(null);
  const [pay, setPay] = useState<"zelle" | "card" | null>(null);
  const [copied, setCopied] = useState(false);
  const system = YEAR_END_SYSTEMS.find((x) => x.key === key);
  const fee = system && pay === "card" ? cardFeeCents(system.cents) : 0;
  const total = system ? system.cents + fee : 0;
  const wa = (m: string) => `${WHATSAPP_URL}?text=${encodeURIComponent(m)}`;

  return (
    <main className={s.page} lang={lang}>
      <div className={s.head}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/carta-2026/logo-cream.png" alt="body shaper system." width={104} height={85} />
        <h1>{t.title}</h1>
        {open && <p>{t.lede}</p>}
        {open && <p className={s.until}>{t.until}</p>}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className={s.wave} src="/images/carta-2026/wave.jpg" alt="" />

      {!open ? (
        <section className={s.body}>
          <p className={s.ended}>{t.ended}</p>
          <a className={s.cta} href={wa(t.askMsg)}>{t.ask}</a>
        </section>
      ) : (
        <section className={s.body}>
          <fieldset>
            <legend>{t.pick}</legend>
            {YEAR_END_SYSTEMS.map((x) => (
              <label key={x.key} className={s.option}>
                <input type="radio" name="system" value={x.key} checked={key === x.key} onChange={() => setKey(x.key)} />
                <span className={s.name}>{x.name}<small>{x.sessions} {t.sessions}</small></span>
                <span className={s.price}>{usd(x.cents)}</span>
              </label>
            ))}
          </fieldset>

          <fieldset>
            <legend>{t.pay}</legend>
            <div className={s.pays}>
              {([["zelle", t.zelle, t.zelleNote], ["card", t.card, t.cardNote]] as const).map(([k, name, note]) => (
                <label key={k} className={s.option}>
                  <input type="radio" name="pay" value={k} checked={pay === k} onChange={() => setPay(k)} />
                  <span className={s.name}>{name}<small>{note}</small></span>
                </label>
              ))}
            </div>
          </fieldset>

          {system && pay && (
            <div className={s.summary} aria-live="polite">
              <p className={s.sumName}>Sculpt Signature™ {system.name}</p>
              <p className={s.sumTotal}><span>{t.total}</span><strong>{usd(total)}</strong></p>
              <p className={s.sumNote}>{t.full}{fee > 0 && ` · ${usd(system.cents)} + ${usd(fee)} ${t.fee}`}</p>
              {pay === "zelle" ? (
                <div className={s.zelle}>
                  <span>{t.sendTo}<b>{ZELLE_EMAIL}</b></span>
                  <button type="button" onClick={() => navigator.clipboard?.writeText(ZELLE_EMAIL).then(() => setCopied(true)).catch(() => undefined)}>{copied ? t.copied : t.copy}</button>
                </div>
              ) : <p className={s.sumNote}>{t.linkNote}</p>}
            </div>
          )}

          {system && pay ? (
            <a className={s.cta} href={wa(t.msg(system.name, pay === "zelle", usd(system.cents), usd(total)))}>{t.cta}</a>
          ) : (
            <p className={s.waiting}>{system ? t.needPay : t.needSystem}</p>
          )}
          <p className={s.note}>{t.note}</p>
        </section>
      )}
    </main>
  );
}
