import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentHubUser, hasPermission } from "@/lib/permissions";
import LetterSender from "./LetterSender";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function YearEndLetterPage() {
  const user = await getCurrentHubUser();
  if (!user) redirect("/hub/login");
  if (!hasPermission(user, "payments.manage")) redirect("/hub/dashboard");
  const clients = await prisma.client.findMany({
    where: { archivedAt: null, clientType: { not: "AMBASSADOR" } },
    orderBy: { firstName: "asc" },
    select: {
      id: true, firstName: true, lastName: true, email: true,
      _count: { select: { appointments: { where: { status: "COMPLETED" } } } },
      emailEvents: { where: { template: "YEAR_END_LETTER", status: { not: "FAILED" } }, select: { sentAt: true }, take: 1 },
    },
  });
  const WELCOME = "cmy82qoha0009jt0877eb5630"; // new client, own version
  const welcome = clients.find((c) => c.id === WELCOME);
  return (
    <div className="cat-body portal-page">
      <div className="portal-page-head">
        <p className="portal-eyebrow">correo</p>
        <h1>carta de fin de año.</h1>
        <p className="dash-subtitle">Solo clientes. Los ambassadors no aparecen aquí y no lo reciben.</p>
      </div>
      <LetterSender
        welcome={welcome ? { name: `${welcome.firstName} ${welcome.lastName}`, email: welcome.email, done: welcome.emailEvents.length > 0 } : null}
        clients={clients.filter((c) => c.id !== WELCOME).map((c) => ({
          id: c.id,
          name: `${c.firstName} ${c.lastName}`,
          greeting: c.firstName,
          email: c.email,
          selected: c._count.appointments > 0,
          done: c.emailEvents.length > 0,
        }))}
      />
    </div>
  );
}
