"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentHubUser, hasPermission } from "@/lib/permissions";
import { getResendClient } from "@/lib/email/resend";
import { buildYearEndLetter } from "@/lib/email/year-end-letter";

const FROM = "Emmy Branger · Body Shaper System™ <hello@bodyshapersystem.com>";
const INBOX = "bodyshapersystem@gmail.com";
const HEADERS = { "List-Unsubscribe": `<mailto:${INBOX}?subject=no%20mas%20promociones>` };
/** New client: gets her own welcome version, sent by hand after the first visit. */
const WELCOME_CLIENT_ID = "cmy82qoha0009jt0877eb5630";
/** Tuesday, December 29, 2026, 10:00 am Miami. */
const SEND_AT = new Date("2026-12-29T15:00:00Z");

async function allowed() {
  const user = await getCurrentHubUser();
  return !!user && hasPermission(user, "payments.manage");
}

export async function sendLetterTest(address: string): Promise<{ ok?: string; error?: string }> {
  if (!(await allowed())) return { error: "No tienes permiso para enviar este correo." };
  {
    const { subject, html } = buildYearEndLetter({ firstName: "Emmy", version: "es", address: address.trim() || "[dirección postal pendiente]" });
    const { error } = await getResendClient().emails.send({ from: FROM, to: INBOX, replyTo: INBOX, subject: `[PRUEBA] ${subject}`, html, headers: HEADERS });
    if (error) return { error: `La prueba no salió: ${error.message}` };
  }
  return { ok: `Prueba enviada a ${INBOX}.` };
}

export async function scheduleLetter(address: string, recipients: string[]): Promise<{ ok?: string; error?: string }> {
  if (!(await allowed())) return { error: "No tienes permiso para enviar este correo." };
  if (address.trim().length < 8) return { error: "Escribe la dirección postal del negocio." };
  if (!recipients.length) return { error: "Elige al menos una persona." };
  const later = SEND_AT.getTime() > Date.now() + 60_000;
  let sent = 0;
  const failed: string[] = [];
  for (const id of recipients.slice(0, 50)) {
    const client = await prisma.client.findUnique({ where: { id }, select: { id: true, firstName: true, email: true, clientType: true, archivedAt: true } });
    // Never ambassadors or archived clients, and never the same person twice.
    if (!client || client.clientType === "AMBASSADOR" || client.archivedAt || client.id === WELCOME_CLIENT_ID) continue;
    if (await prisma.emailEvent.findFirst({ where: { clientId: client.id, template: "YEAR_END_LETTER", status: { not: "FAILED" } } })) continue;
    const { subject, html } = buildYearEndLetter({ firstName: client.firstName, version: "es", address });
    const event = await prisma.emailEvent.create({ data: { clientId: client.id, template: "YEAR_END_LETTER", senderEmail: FROM, recipient: client.email, status: "QUEUED" } });
    const { data, error } = await getResendClient().emails.send({ from: FROM, to: client.email, replyTo: INBOX, subject, html, headers: HEADERS, ...(later ? { scheduledAt: SEND_AT.toISOString() } : {}) });
    await prisma.emailEvent.update({
      where: { id: event.id },
      data: error ? { status: "FAILED", failedAt: new Date(), errorMessage: error.message } : { status: "SENT", sentAt: later ? SEND_AT : new Date(), providerMessageId: data?.id },
    });
    if (error) failed.push(client.firstName);
    else sent++;
    await new Promise((ok) => setTimeout(ok, 600));
  }
  revalidatePath("/hub/year-end-letter");
  if (failed.length) return { error: `Listos: ${sent}. No salió para: ${failed.join(", ")}.` };
  return { ok: later ? `Programado para ${sent} personas, el 29 de diciembre a las 10:00 am.` : `Enviado a ${sent} personas.` };
}

/** Welcome version for the new client. `test` sends it to the business inbox instead. */
export async function sendWelcomeLetter(address: string, test: boolean): Promise<{ ok?: string; error?: string }> {
  if (!(await allowed())) return { error: "No tienes permiso para enviar este correo." };
  if (!test && address.trim().length < 8) return { error: "Escribe la dirección postal del negocio." };
  const client = await prisma.client.findUnique({ where: { id: WELCOME_CLIENT_ID }, select: { id: true, firstName: true, email: true, archivedAt: true } });
  if (!client || client.archivedAt) return { error: "No encontré a esta clienta." };
  const { subject, html } = buildYearEndLetter({ firstName: client.firstName, version: "welcome", address: address.trim() || "[dirección postal pendiente]" });
  if (test) {
    const { error } = await getResendClient().emails.send({ from: FROM, to: INBOX, replyTo: INBOX, subject: `[PRUEBA] ${subject}`, html, headers: HEADERS });
    return error ? { error: `La prueba no salió: ${error.message}` } : { ok: `Prueba enviada a ${INBOX}.` };
  }
  if (await prisma.emailEvent.findFirst({ where: { clientId: client.id, template: "YEAR_END_LETTER", status: { not: "FAILED" } } })) return { error: "Ya se le envió." };
  const event = await prisma.emailEvent.create({ data: { clientId: client.id, template: "YEAR_END_LETTER", senderEmail: FROM, recipient: client.email, status: "QUEUED" } });
  const { data, error } = await getResendClient().emails.send({ from: FROM, to: client.email, replyTo: INBOX, subject, html, headers: HEADERS });
  await prisma.emailEvent.update({
    where: { id: event.id },
    data: error ? { status: "FAILED", failedAt: new Date(), errorMessage: error.message } : { status: "SENT", sentAt: new Date(), providerMessageId: data?.id },
  });
  revalidatePath("/hub/year-end-letter");
  return error ? { error: `No salió: ${error.message}` } : { ok: `Enviado a ${client.firstName}.` };
}
