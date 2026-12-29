import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentHubUser, hasPermission } from "@/lib/permissions";
import LetterSender from "../LetterSender";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Direct link: only the new client's welcome letter. */
export default async function WelcomeLetterPage() {
  const user = await getCurrentHubUser();
  if (!user) redirect("/hub/login");
  if (!hasPermission(user, "payments.manage")) redirect("/hub/dashboard");
  const c = await prisma.client.findUnique({
    where: { id: "cmy82qoha0009jt0877eb5630" },
    select: { firstName: true, lastName: true, email: true, emailEvents: { where: { template: "YEAR_END_LETTER", status: { not: "FAILED" } }, select: { id: true }, take: 1 } },
  });
  if (!c) redirect("/hub/year-end-letter");
  return (
    <div className="cat-body portal-page">
      <LetterSender clients={[]} onlyWelcome welcome={{ name: `${c.firstName} ${c.lastName}`, email: c.email, done: c.emailEvents.length > 0 }} />
    </div>
  );
}
