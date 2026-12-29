import { SESSIONS_ONLY } from "@/lib/visit-services";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import BodyTypeIllustration from "@/components/BodyTypeIllustration";
import { TargetMarkIcon } from "./BlueprintIcons";
import { BODY_TYPE_CONTENT, getBodyTypeRationale } from "@/lib/body-types";
import EditSystemDetailsSheet from "./EditSystemDetailsSheet";
import AddNewSystemButton from "./AddNewSystemButton";
import CompressionGarmentCard from "./CompressionGarmentCard";
import PersonalizedSystemCard from "@/components/PersonalizedSystemCard";
import MarkSystemCompletedButton from "./MarkSystemCompletedButton";
import SendGoogleReviewButton from "./SendGoogleReviewButton";
import SystemCompletionEditor from "./SystemCompletionEditor";
import RecordRenphoScanSheet from "./RecordRenphoScanSheet";
import BodyTypeSheet from "./BodyTypeSheet";
import MeasurementCompare from "./MeasurementCompare";
import BodyCompositionGlance from "./BodyCompositionGlance";
import MeasurementsGlance from "./MeasurementsGlance";
import { getPhotoSignedUrl } from "./blueprint-actions";
import { getBusinessTimezone, formatDateInTimezone } from "@/lib/format-datetime";
import { computeBlueprintScore } from "@/lib/blueprint-score";
import MidpointDataView from "./MidpointDataView";
import AppointmentQuickEdit from "../../dashboard/AppointmentQuickEdit";
import { formatTimeInTimezone } from "@/lib/format-datetime";
import { getPositiveCompositionChanges, getPositiveMeasurementChanges, getCompositionClosingPhrase, MEASUREMENTS_CLOSING_PHRASE } from "@/lib/progress-celebration";

type ClientWithBlueprint = Prisma.ClientGetPayload<{
  include: {
    blueprintAssessments: {
      include: {
        bodyMeasurements: true;
        renphoScans: true;
        photos: true;
        specialistObservations: true;
        strategyChanges: true;
      };
    };
  };
}>;

const STATUS_LABELS: Record<string, string> = {
  INTAKE_SUBMITTED: "Intake Submitted",
  BASELINE_PENDING: "Baseline Pending",
  BASELINE_COMPLETED: "Baseline Completed",
  VALIDATED: "Validated",
  IN_PROGRESS: "Active Treatment",
  COMPLETED: "Completed",
  SUPERSEDED: "Superseded",
  ARCHIVED: "Archived",
  DRAFT: "Draft",
  ACTIVE: "Active",
};

// Real-status -> editorial "Journey Phase" grouping. This is a display-only
// relabeling of the existing AssessmentStatus enum (same source data as
// STATUS_LABELS above) — never a separately computed/fabricated value.
const PHASE_BY_STATUS: Record<string, { num: string; name: string }> = {
  DRAFT: { num: "01", name: "Foundation" },
  INTAKE_SUBMITTED: { num: "01", name: "Foundation" },
  ACTIVE: { num: "01", name: "Foundation" },
  BASELINE_PENDING: { num: "01", name: "Foundation" },
  BASELINE_COMPLETED: { num: "02", name: "Activation" },
  VALIDATED: { num: "02", name: "Activation" },
  IN_PROGRESS: { num: "03", name: "Transformation" },
  COMPLETED: { num: "05", name: "Maintenance" },
  SUPERSEDED: { num: "—", name: "Superseded" },
  ARCHIVED: { num: "—", name: "Archived" },
};

const PHOTO_SLOTS = [
  { type: "FRONT", label: "Front" },
  { type: "LEFT", label: "Left Profile" },
  { type: "RIGHT", label: "Right Profile" },
  { type: "BACK", label: "Back" },
] as const;

function money(cents: number) {
  return `$${(cents / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function EmptyState({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="bbp-empty">
      <TargetMarkIcon size={30} />
      <p className="bbp-empty-title">{title}</p>
      <p className="bbp-empty-sub">{sub}</p>
    </div>
  );
}

function SectionLabel({ num, title, right }: { num: string; title: string; right?: string }) {
  return (
    <div className="bbp-section-label">
      <div className="bbp-section-label-left">
        <span className="bbp-section-num">{num}</span>
        <span className="bbp-section-div">|</span>
        <h3 className="bbp-section-title">{title}</h3>
      </div>
      <div className="bbp-section-rule" />
      {right && <span className="bbp-section-right">{right}</span>}
    </div>
  );
}

function JourneyIcon({ type }: { type: "created" | "validated" | "strategy" | "session" | "payment" | "photo" }) {
  const common = { viewBox: "0 0 24 24", fill: "none" as const, width: 16, height: 16 };
  switch (type) {
    case "validated":
      return (
        <svg {...common}>
          <path d="M5 12.5l4.5 4.5L19 7" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );
    case "session":
      return (
        <svg {...common}>
          <rect x="3.5" y="4.5" width="17" height="16" rx="2" stroke="currentColor" strokeWidth="1.2" />
          <line x1="3.5" y1="9" x2="20.5" y2="9" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      );
    case "payment":
      return (
        <svg {...common}>
          <rect x="2.5" y="6" width="19" height="13" rx="2" stroke="currentColor" strokeWidth="1.2" />
          <line x1="2.5" y1="10" x2="21.5" y2="10" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      );
    case "photo":
      return (
        <svg {...common}>
          <rect x="3" y="6" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="12" cy="13" r="3.5" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      );
    case "strategy":
      return (
        <svg {...common}>
          <path d="M7 3.5c0 5 10 5 10 10s-10 5-10 10" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.2" />
          <path d="M12 8v4l2.5 2.2" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      );
  }
}

function QuickActionIcon({ name }: { name: "calendar" | "card" | "doc" | "mail" | "camera" | "star" | "person" }) {
  const common = { viewBox: "0 0 24 24", fill: "none" as const, width: 20, height: 20 };
  switch (name) {
    case "calendar":
      return (
        <svg {...common}>
          <rect x="3.5" y="4.5" width="17" height="16" rx="2" stroke="currentColor" strokeWidth="1.2" />
          <line x1="3.5" y1="9" x2="20.5" y2="9" stroke="currentColor" strokeWidth="1.2" />
          <line x1="8" y1="2.5" x2="8" y2="6.5" stroke="currentColor" strokeWidth="1.2" />
          <line x1="16" y1="2.5" x2="16" y2="6.5" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      );
    case "card":
      return (
        <svg {...common}>
          <rect x="2.5" y="6" width="19" height="13" rx="2" stroke="currentColor" strokeWidth="1.2" />
          <line x1="2.5" y1="10" x2="21.5" y2="10" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      );
    case "doc":
      return (
        <svg {...common}>
          <path d="M6 3.5h9l3 3V20.5H6z" stroke="currentColor" strokeWidth="1.1" />
          <line x1="9" y1="9.5" x2="16" y2="9.5" stroke="currentColor" strokeWidth="1.1" />
          <line x1="9" y1="13.5" x2="16" y2="13.5" stroke="currentColor" strokeWidth="1.1" />
        </svg>
      );
    case "mail":
      return (
        <svg {...common}>
          <rect x="2.5" y="5" width="19" height="14" rx="2" stroke="currentColor" strokeWidth="1.2" />
          <path d="M3 6.5l9 6.5 9-6.5" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      );
    case "camera":
      return (
        <svg {...common}>
          <rect x="3" y="7" width="18" height="13" rx="2" stroke="currentColor" strokeWidth="1.1" />
          <circle cx="12" cy="13.5" r="3.5" stroke="currentColor" strokeWidth="1.1" />
        </svg>
      );
    case "star":
      return (
        <svg {...common}>
          <path d="M12 3.5l2.5 5.5 6 0.7-4.4 4 1.2 5.9-5.3-3-5.3 3 1.2-5.9-4.4-4 6-0.7z" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="8.5" r="3.5" stroke="currentColor" strokeWidth="1.2" />
          <path d="M5 20c1.5-4 4.5-6 7-6s5.5 2 7 6" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      );
  }
}


/**
 * The premium "Blueprint report" reading experience — an ADDITIVE
 * presentation layer above the existing functional Blueprint tab
 * (forms/validation/photo upload all untouched, rendered below this).
 * Every figure here is real: no fabricated "Transformation Score",
 * no invented star-rated "Clinical Analysis" categories (no schema
 * exists for those), and no fabricated "Blueprint Score™" composite —
 * the completion ring below is the real sessions-completed percentage
 * that already existed here, restyled. See inline notes for the
 * honest substitutions made in place of mockup elements without
 * backing data.
 */
export default async function BlueprintReport({
  client,
  clientId,
  mode = "owner",
}: {
  client: ClientWithBlueprint;
  clientId: string;
  mode?: "owner" | "client";
}) {
  const assessment = client.blueprintAssessments[0];
  if (!assessment) return null;

  const [completedCount, nextAppointment, paidAgg, specialist, completedAppointments, paidPayments, timezone, blueprintScore, midpointReview, latestSessionCandidates] = await Promise.all([
    // Per direction: an appointment counts as done once its time has
    // passed, without requiring the Owner to manually flip its status
    // to Completed first. Still respects explicit CANCELLED/NO_SHOW
    // (those are never counted) — only SCHEDULED-and-past-time or a
    // real COMPLETED status both count.
    prisma.appointment.count({
      where: { clientId, ...SESSIONS_ONLY, OR: [{ status: "COMPLETED" }, { status: "SCHEDULED", startsAt: { lt: new Date() } }] },
    }),
    prisma.appointment.findFirst({ where: { clientId, status: "SCHEDULED", startsAt: { gte: new Date() } }, orderBy: { startsAt: "asc" } }),
    prisma.payment.aggregate({ where: { clientId, status: "PAID" }, _sum: { amountCents: true } }),
    assessment.validatedById ? prisma.user.findUnique({ where: { id: assessment.validatedById } }) : Promise.resolve(null),
    prisma.appointment.findMany({
      where: { clientId, ...SESSIONS_ONLY, OR: [{ status: "COMPLETED" }, { status: "SCHEDULED", startsAt: { lt: new Date() } }] },
      orderBy: { startsAt: "asc" },
    }),
    prisma.payment.findMany({ where: { clientId, status: "PAID" }, orderBy: { paidAt: "asc" } }),
    getBusinessTimezone(),
    computeBlueprintScore(clientId),
    prisma.midpointReview.findFirst({ where: { assessmentId: assessment.id } }),
    prisma.appointment.findMany({ where: { clientId }, orderBy: { startsAt: "desc" }, take: 10 }),
  ]);
  const latestSession = latestSessionCandidates.find((a) => a.technologies != null) ?? null;
  const nextPendingPayment = await prisma.payment.findFirst({
    where: { clientId, status: { in: ["PENDING", "PARTIAL"] } },
    orderBy: { dueDate: "asc" },
  });
  const lastPaymentMethod = paidPayments[paidPayments.length - 1]?.method ?? null;
  const specialistName = specialist?.fullName ?? null;

  // Client mode must never surface internal-only specialist notes —
  // same real visibility field already used for Photos/Documents.
  const visibleObservations =
    mode === "client" ? assessment.specialistObservations.filter((o) => o.visibility === "CLIENT_VISIBLE") : assessment.specialistObservations;

  const totalSessions = assessment.validatedSessionCount ?? null;
  const realCompletedForBlueprint = completedCount + (assessment.priorCompletedSessions ?? 0);
  const completionPercent = totalSessions !== null && totalSessions > 0 ? Math.round((realCompletedForBlueprint / totalSessions) * 100) : null;
  const paidCents = paidAgg._sum.amountCents ?? 0;
  const planTotalCents = assessment.planTotalCents;
  const balanceCents = planTotalCents !== null ? Math.max(planTotalCents - paidCents, 0) : null;

  const latestRenpho = assessment.renphoScans[0];
  const latestBodyMeasurement = assessment.bodyMeasurements[0];

  // Two real, independent "Last Updated" dates — computed from actual
  // record timestamps already loaded above, never a manually-bumped
  // field that could be forgotten. Blueprint's date only ever reflects
  // real body data (measurements/RENPHO/photos); Systems & Sessions'
  // date only ever reflects real system/session activity
  // (assessment.updatedAt bumps only via updateSystemDetails/
  // markSystemCompleted — which never touch BodyMeasurement/
  // Measurement/Photo rows — plus real logged sessions). Neither ever
  // borrows the other's signal.
  const blueprintLastUpdated = [
    latestBodyMeasurement?.createdAt,
    latestRenpho?.createdAt,
    assessment.photos[0]?.uploadedAt,
  ]
    .filter((d): d is Date => !!d)
    .sort((a, b) => b.getTime() - a.getTime())[0] ?? null;

  const systemsSessionsLastUpdated = [assessment.updatedAt, latestSessionCandidates[0]?.startsAt]
    .filter((d): d is Date => !!d)
    .sort((a, b) => b.getTime() - a.getTime())[0] ?? null;

  // Congratulations overlay — real, computed positive-progress
  // detection (never assumes an increase or decrease is automatically
  // good; weight ↓ is only celebrated when it isn't the client's
  // explicit weight-gain goal). Only ever shown to the client, and
  // only once per new scan/measurement (client.lastCelebratedXId
  // tracks what's already been shown).
  const previousRenpho = assessment.renphoScans[1];
  const compositionChanges =
    mode === "client" && latestRenpho && previousRenpho
      ? getPositiveCompositionChanges(latestRenpho, previousRenpho, assessment.treatmentInterests ?? "", "lb")
      : [];
  const shouldCelebrateComposition =
    mode === "client" && latestRenpho != null && client.lastCelebratedMeasurementId !== latestRenpho.id && compositionChanges.length > 0;
  const compositionCelebration = shouldCelebrateComposition
    ? {
        changes: compositionChanges,
        closingPhrase: getCompositionClosingPhrase(compositionChanges),
        compareLabel: previousRenpho
          ? `between ${previousRenpho.scanDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} and ${latestRenpho.scanDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
          : "since your last scan",
      }
    : null;

  const previousBodyMeasurement = assessment.bodyMeasurements[1];
  const measurementChanges =
    mode === "client" && latestBodyMeasurement && previousBodyMeasurement
      ? getPositiveMeasurementChanges(latestBodyMeasurement, previousBodyMeasurement, "cm")
      : [];
  const shouldCelebrateMeasurements =
    mode === "client" &&
    latestBodyMeasurement != null &&
    client.lastCelebratedBodyMeasurementId !== latestBodyMeasurement.id &&
    measurementChanges.length > 0;
  const measurementsCelebration = shouldCelebrateMeasurements
    ? {
        changes: measurementChanges,
        closingPhrase: MEASUREMENTS_CLOSING_PHRASE,
        compareLabel: previousBodyMeasurement
          ? `between ${previousBodyMeasurement.measuredAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} and ${latestBodyMeasurement.measuredAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
          : "since your last check-in",
      }
    : null;
  const firstBodyMeasurement = assessment.bodyMeasurements[assessment.bodyMeasurements.length - 1];
  const photos = assessment.photos;

  function delta(latest: number | null | undefined, first: number | null | undefined) {
    if (latest == null || first == null) return null;
    const d = latest - first;
    return d;
  }

  const journey = [
    { at: assessment.createdAt, label: "Blueprint Submitted", type: "created" as const },
    ...(assessment.validatedAt ? [{ at: assessment.validatedAt, label: "Blueprint Validated", type: "validated" as const }] : []),
    ...assessment.strategyChanges.map((s) => ({ at: s.changedAt, label: "Strategy Updated", type: "strategy" as const })),
    ...completedAppointments.map((a, i) => ({ at: a.startsAt, label: `Session ${i + 1} Completed`, type: "session" as const })),
    ...paidPayments.map((p) => ({ at: p.paidAt ?? p.createdAt, label: `Payment Received — ${money(p.amountCents)}`, type: "payment" as const })),
    ...(assessment.photos.length > 0
      ? [{ at: assessment.photos[assessment.photos.length - 1].uploadedAt, label: "Progress Photos Uploaded", type: "photo" as const }]
      : []),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());

  const phase = PHASE_BY_STATUS[assessment.status] ?? { num: "—", name: STATUS_LABELS[assessment.status] ?? assessment.status };

  // Real photo signed URLs, grouped by the actual PhotoType enum values —
  // no fabricated "45°" or "Before/After" slot types (those don't exist
  // in the schema). Before/After is a genuine same-type comparison,
  // computed from real FRONT photos rather than a separate slot.
  const photoTiles = await Promise.all(
    PHOTO_SLOTS.map(async ({ type, label }) => {
      const typePhotos = photos.filter((p) => p.type === type);
      const latest = typePhotos[0];
      const url = latest ? await getPhotoSignedUrl(latest.storagePath) : null;
      return { type, label, latest, url };
    })
  );
  const frontPhotos = photos.filter((p) => p.type === "FRONT");
  const beforeAfter =
    frontPhotos.length >= 2
      ? {
          before: frontPhotos[frontPhotos.length - 1],
          after: frontPhotos[0],
        }
      : null;
  const [beforeUrl, afterUrl] = beforeAfter
    ? await Promise.all([getPhotoSignedUrl(beforeAfter.before.storagePath), getPhotoSignedUrl(beforeAfter.after.storagePath)])
    : [null, null];

  // Client-visible photos available to feature on the System Completion™
  // landing page — resolved here (server side) so the editor component
  // just needs to render <img>, no extra client-side fetching.
  const completionPhotoOptions = await Promise.all(
    photos
      .filter((p) => p.visibility === "CLIENT_VISIBLE")
      .map(async (p) => ({
        id: p.id,
        url: await getPhotoSignedUrl(p.storagePath),
        label: `${p.type}${p.takenAt ? " — " + p.takenAt.toISOString().slice(0, 10) : ""}`,
      }))
  ).then((list) => list.filter((p): p is { id: string; url: string; label: string } => Boolean(p.url)));

  // Real historical series (ascending) for the progress preview chart —
  // no synthetic data points.
  const weightSeries = [...assessment.renphoScans].reverse().filter((s) => s.weightKg != null);
  const bodyFatSeries = [...assessment.renphoScans].reverse().filter((s) => s.bodyFatPercent != null);

  return (
    <div className="bbp-root">
      {/* ---------- Hero Photo — now shown in both Owner Hub and Client Portal per direction ---------- */}
      <div data-bp-tab="overview" className="bbp-hero-photo-wrap bbp-hero-photo-wrap-editorial">
        <img src="/images/blueprint/hero-blueprint-experience.jpg" alt="Emmy Branger, founder of Body Shaper System" className="bbp-hero-photo-block bbp-hero-photo-block-dark" />
        <div className="bbp-hero-photo-darken" />
        <div className="bbp-hero-wordmark">
          <span>body</span>
          <span>shaper</span>
          <span>system.</span>
        </div>
        <div className="bbp-hero-photo-overlay bbp-hero-photo-overlay-editorial">
          <p className="bbp-hero-heading-line1">THE BODY</p>
          <p className="bbp-hero-heading-line2">blueprint</p>
          <div className="bbp-hero-gold-rule" />
          <p className="bbp-hero-welcome-line bbp-hero-welcome-line-onphoto">Welcome back,</p>
          <p className="bbp-hero-name bbp-hero-name-onphoto">
            {client.firstName} {client.lastName}
          </p>
        </div>
      </div>

      {/* ---------- Executive Summary ---------- */}
      <div data-bp-tab="overview" className="bbp-hero">
        <div className="bbp-hero-welcome bp-tex-cream">
          <div className="bbp-hero-welcome-body">
            <div>
              <div className="bbp-badge-row">
                {assessment.recommendedSystem && <span className="bbp-badge">{assessment.recommendedSystem}</span>}
                <span className="bbp-badge">{STATUS_LABELS[assessment.status] ?? assessment.status}</span>
              </div>
              {blueprintLastUpdated && (
                <p className="pjic-recipient" style={{ marginTop: 6, letterSpacing: "0.04em", textTransform: "uppercase", fontSize: 10.5 }}>
                  Last Updated: {formatDateInTimezone(blueprintLastUpdated, timezone)}
                </p>
              )}
              <p className="bbp-hero-sub">Client since {formatDateInTimezone(client.createdAt, timezone)}</p>
              <p className="bbp-hero-message">
                {assessment.status === "COMPLETED"
                  ? "Your transformation program is complete — review your full journey below."
                  : "Your personalized strategy, progress, and results — all in one place."}
              </p>
            </div>
            <div className="bbp-hero-meta">
              <div>
                <p className="bbp-hero-meta-label">Blueprint Created</p>
                <p className="bbp-hero-meta-value">{formatDateInTimezone(assessment.createdAt, timezone)}</p>
              </div>
              <div>
                <p className="bbp-hero-meta-label">Last Updated</p>
                <p className="bbp-hero-meta-value">{formatDateInTimezone(assessment.updatedAt, timezone)}</p>
              </div>
              <div>
                <p className="bbp-hero-meta-label">Specialist</p>
                <p className="bbp-hero-meta-value">{specialistName ?? "Not yet assigned"}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="bbp-hero-side">
          <div className="bbp-completion-card">
            <div>
              <p className="bbp-hero-meta-label" style={{ color: "rgba(241,235,225,0.6)" }}>Program Completion</p>
              <p className="bbp-completion-value">{completionPercent !== null ? `${completionPercent}%` : "—"}</p>
              <p style={{ fontFamily: "var(--sans)", fontSize: 10, color: "rgba(241,235,225,0.6)", marginTop: 2 }}>
                {totalSessions !== null
                  ? `${realCompletedForBlueprint} of ${totalSessions} sessions`
                  : `${realCompletedForBlueprint} sessions completed · plan not set yet`}
              </p>
            </div>
            <TargetMarkIcon size={32} />
          </div>
        </div>
      </div>

      {/* ---------- Section 01: Body Composition ---------- */}
      <div data-bp-tab="composition" style={{ marginTop: 32, marginBottom: 40 }}>
        <SectionLabel num="01" title="Your Body Composition" right="baseline overview" />
        {mode === "owner" && (
          <div style={{ marginBottom: 12 }}>
            <RecordRenphoScanSheet clientId={clientId} assessmentId={assessment.id} />
          </div>
        )}
        <div className="bbp-composition">
          <div className="bbp-card bbp-card-dark bbp-composition-visual">
            <div>
              <p className="bbp-composition-heading">
                your body
                <br />
                at a glance.
              </p>
              <p className="bbp-composition-copy">These numbers tell a story. We're here to rewrite it.</p>
              <span className="bbp-composition-rule" />
              {latestRenpho ? (
                <BodyCompositionGlance
                  latestRenpho={latestRenpho}
                  previousRenpho={assessment.renphoScans[1]}
                  measurementId={latestRenpho?.id}
                  celebration={compositionCelebration}
                  persistentShareData={
                    mode === "client" && compositionChanges.length > 0 && latestRenpho
                      ? {
                          changes: compositionChanges,
                          closingPhrase: getCompositionClosingPhrase(compositionChanges),
                          compareLabel: previousRenpho
                            ? `between ${previousRenpho.scanDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} and ${latestRenpho.scanDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
                            : "since your last scan",
                        }
                      : null
                  }
                />
              ) : (
                <EmptyState title="no composition data yet." sub="Record a RENPHO scan to populate this section of the Blueprint." />
              )}
            </div>

            <div className="bbp-composition-illustration-wrap">
              {blueprintScore && (
                <div className="bbp-score-gauge" style={{ background: `conic-gradient(#C9A876 ${blueprintScore.score * 3.6}deg, rgba(255,255,255,0.12) 0)` }}>
                  <div className="bbp-score-gauge-inner">
                    <strong>{blueprintScore.score}</strong>
                    <span>Blueprint
                      <br />Score™</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="bbp-glance-footer">
            <div>
              <p className="bbp-glance-footer-label">Last Updated</p>
              <p className="bbp-glance-footer-value">{formatDateInTimezone(latestRenpho?.scanDate ?? assessment.updatedAt, timezone)}</p>
            </div>
            <div>
              <p className="bbp-glance-footer-label">Body Profile</p>
              <p className="bbp-glance-footer-value">{assessment.bodyType ? BODY_TYPE_CONTENT[assessment.bodyType].label : "Not set"}</p>
            </div>
            <div className="bbp-glance-footer-metal">
              <p className="bbp-glance-footer-label">Journey Phase</p>
              <p className="bbp-glance-footer-value">
                Phase {phase.num} — {phase.name}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ---------- Midpoint Data™ ---------- */}
      <div data-bp-tab="composition" style={{ marginBottom: 40 }}>
        <MidpointDataView
          review={
            midpointReview
              ? {
                  id: midpointReview.id,
                  hasSufficientData: midpointReview.hasSufficientData,
                  baselineWeightKg: midpointReview.baselineWeightKg,
                  baselineBodyFatPercent: midpointReview.baselineBodyFatPercent,
                  baselineMuscleMassKg: midpointReview.baselineMuscleMassKg,
                  baselineSkeletalMuscleKg: midpointReview.baselineSkeletalMuscleKg,
                  baselineBodyWaterPercent: midpointReview.baselineBodyWaterPercent,
                  baselineWaistCm: midpointReview.baselineWaistCm,
                  midpointWeightKg: midpointReview.midpointWeightKg,
                  midpointBodyFatPercent: midpointReview.midpointBodyFatPercent,
                  midpointMuscleMassKg: midpointReview.midpointMuscleMassKg,
                  midpointSkeletalMuscleKg: midpointReview.midpointSkeletalMuscleKg,
                  midpointBodyWaterPercent: midpointReview.midpointBodyWaterPercent,
                  midpointWaistCm: midpointReview.midpointWaistCm,
                  insightText: midpointReview.insightText,
                  nextPhaseCategory: midpointReview.nextPhaseCategory,
                  nextPhaseCopy: midpointReview.nextPhaseCopy,
                  suggestedAddOn: midpointReview.suggestedAddOn,
                  reviewStatus: midpointReview.reviewStatus,
                  clientRequestedExploreAt: midpointReview.clientRequestedExploreAt ? midpointReview.clientRequestedExploreAt.toISOString() : null,
                }
              : null
          }
          totalSessions={totalSessions}
          completedSessions={realCompletedForBlueprint}
          systemName={assessment.recommendedSystem ?? "Personalized System™"}
          mode={mode}
        />
      </div>

      {/* ---------- Section 02 / 03 / 04 ---------- */}
      <div className="bbp-row-3" style={{ marginBottom: 40 }}>
        {/* 02 — Measurements */}
        <div data-bp-tab="measurements" className="bbp-card bbp-card-dark bbp-composition-visual bbp-measurements-final">
          <div>
            <p className="bbp-composition-heading">
              your measurements
              <br />
              at a glance.
            </p>
            <p className="bbp-composition-copy">Your baseline — tracked with precision, session after session.</p>
            <span className="bbp-composition-rule" />
            {latestBodyMeasurement ? (
              <MeasurementsGlance
                latestBodyMeasurement={latestBodyMeasurement}
                previousBodyMeasurement={assessment.bodyMeasurements[1]}
                bodyMeasurementId={latestBodyMeasurement?.id}
                celebration={measurementsCelebration}
                persistentShareData={
                  mode === "client" && measurementChanges.length > 0 && latestBodyMeasurement
                    ? {
                        changes: measurementChanges,
                        closingPhrase: MEASUREMENTS_CLOSING_PHRASE,
                        compareLabel: previousBodyMeasurement
                          ? `between ${previousBodyMeasurement.measuredAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} and ${latestBodyMeasurement.measuredAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
                          : "since your last check-in",
                      }
                    : null
                }
              />
            ) : (
              <EmptyState title="no measurements yet." sub="Professional measurements will be recorded during your first Blueprint Session™." />
            )}
            <MeasurementCompare measurements={assessment.bodyMeasurements} />
          </div>
        </div>

        {/* 03 — Body Profile (bodyType is the single source of truth) */}
        <div data-bp-tab="bodytype" className="bbp-card bbp-profile-card">
          <p style={{ fontFamily: "var(--sans)", fontSize: 13, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>
              <span className="bbp-section-num">03</span> <span className="bbp-section-div">|</span> body type
            </span>
            {mode === "owner" && <BodyTypeSheet clientId={clientId} currentBodyType={assessment.bodyType} />}
          </p>
          <div style={{ marginTop: 14 }}>
            <BodyTypeIllustration bodyType={assessment.bodyType} maxHeight={200} />
          </div>
          {assessment.bodyType ? (
            <>
              <p className="bbp-profile-label">{BODY_TYPE_CONTENT[assessment.bodyType].label}</p>
              <p className="bbp-profile-desc">{BODY_TYPE_CONTENT[assessment.bodyType].description}</p>
              <p className="bbp-focus-label">primary focus</p>
              <ul className="bbp-focus-list">
                {BODY_TYPE_CONTENT[assessment.bodyType].focus.map((f) => (
                  <li key={f}>
                    <span className="bbp-focus-dot" /> {f}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="bbp-profile-desc" style={{ marginTop: 18 }}>
              Not assessed yet. The specialist sets this once from the Blueprint Assessment tab below.
            </p>
          )}
        </div>

        {/* 04 — Personalized System (real fields: recommendedSystem, treatmentInterests, goals, frequency) */}
        <div data-bp-tab="system" className="bbp-panel">
          <p className="bbp-panel-title" style={{ marginBottom: 14, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>
              <span className="bbp-section-num">04</span> <span className="bbp-section-div">|</span> personalized system™
            </span>
            {mode === "owner" && (
              <EditSystemDetailsSheet
                assessmentId={assessment.id}
                recommendedSystem={assessment.recommendedSystem ?? ""}
                treatmentInterests={assessment.treatmentInterests ?? ""}
                goals={assessment.goals ?? ""}
                validatedFrequency={assessment.validatedFrequency ?? assessment.initialFrequency ?? ""}
                validatedSessionCount={String(assessment.validatedSessionCount ?? assessment.initialSessionCount ?? "")}
                complementarySessions={assessment.complementarySessions ?? ""}
                homeCareGuidance={assessment.homeCareGuidance ?? ""}
                priorCompletedSessions={String(assessment.priorCompletedSessions ?? 0)}
              />
            )}
          </p>

          {systemsSessionsLastUpdated && (
            <p className="pjic-recipient" style={{ marginBottom: 14, letterSpacing: "0.04em", textTransform: "uppercase", fontSize: 10.5 }}>
              Last Updated: {formatDateInTimezone(systemsSessionsLastUpdated, timezone)}
            </p>
          )}

          {client.blueprintAssessments.length > 1 && (
            <div className="bbp-system-history">
              {client.blueprintAssessments
                .slice(1)
                .slice()
                .reverse()
                .map((past) => (
                  <div key={past.id} className="bbp-system-history-row">
                    <span className="pjic-recipient">{past.recommendedSystem ?? "Personalized System™"}</span>
                    <span className="isd-protocol-tag">
                      {past.status === "COMPLETED" ? "Completed" : "Ended"}
                      {past.completedAt ? ` ${past.completedAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : ""}
                    </span>
                  </div>
                ))}
            </div>
          )}

          {assessment.recommendedSystem ? (
            <>
              {client.blueprintAssessments.length > 1 && <p className="pjic-recipient" style={{ marginBottom: 8 }}>Current:</p>}
              <PersonalizedSystemCard
                systemName={assessment.recommendedSystem}
                frequency={assessment.validatedFrequency ?? assessment.initialFrequency}
                sessionsCompleted={realCompletedForBlueprint}
                totalSessions={totalSessions}
                currentPhase={null}
                progressPercent={completionPercent}
              />
            </>
          ) : (
            <EmptyState title="no system assigned yet." sub="Assign a Personalized System™ once the strategy is set." />
          )}

          {mode === "owner" && (
            <div style={{ marginTop: 14 }}>
              <AddNewSystemButton clientId={clientId} />
            </div>
          )}

          {assessment.goals && (
            <ul className="bbp-protocol-list">
              <li>
                <span className="bbp-focus-dot" style={{ background: "var(--bbp-gold-dark)" }} /> Goals: {assessment.goals}
              </li>
            </ul>
          )}
        </div>
      </div>

      {/* ---------- Section 05 / 06 ---------- */}
      <div className="bbp-row-2" style={{ marginBottom: 40 }}>
        {/* 05 — System Architecture (real fields: treatmentInterests, complementarySessions, homeCareGuidance) */}
        <div data-bp-tab="system" className="bbp-card bbp-panel bp-tex-cream">
          <p className="bbp-panel-title" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>
              <span className="bbp-section-num">05</span> <span className="bbp-section-div">|</span> your system architecture™
            </span>
            {mode === "owner" && (
              <EditSystemDetailsSheet
                assessmentId={assessment.id}
                recommendedSystem={assessment.recommendedSystem ?? ""}
                treatmentInterests={assessment.treatmentInterests ?? ""}
                goals={assessment.goals ?? ""}
                validatedFrequency={assessment.validatedFrequency ?? assessment.initialFrequency ?? ""}
                validatedSessionCount={String(assessment.validatedSessionCount ?? assessment.initialSessionCount ?? "")}
                complementarySessions={assessment.complementarySessions ?? ""}
                homeCareGuidance={assessment.homeCareGuidance ?? ""}
                priorCompletedSessions={String(assessment.priorCompletedSessions ?? 0)}
              />
            )}
          </p>
          {mode === "owner" && assessment.status !== "COMPLETED" && (
            <MarkSystemCompletedButton clientId={clientId} assessmentId={assessment.id} />
          )}
          {mode === "owner" && (
            <SendGoogleReviewButton clientId={clientId} assessmentId={assessment.id} alreadySent={!!assessment.reviewRequestSentAt} />
          )}
          {mode === "owner" && (
            <SystemCompletionEditor
              clientId={clientId}
              assessmentId={assessment.id}
              initialHighlights={assessment.completionHighlights ?? ""}
              initialNextSystemName={assessment.nextSystemName ?? ""}
              initialNextSystemProposal={assessment.nextSystemProposal ?? ""}
              initialSelectedPhotoIds={
                Array.isArray(assessment.completionPhotoUrls)
                  ? (assessment.completionPhotoUrls as unknown[]).filter((v): v is string => typeof v === "string")
                  : []
              }
              photoOptions={completionPhotoOptions}
            />
          )}
          <div className="bbp-arch-grid">
            <div>
              <p className="bbp-arch-col-label">technologies / interests</p>
              {assessment.treatmentInterests
                ? assessment.treatmentInterests.split(",").map((t) => (
                    <p className="bbp-arch-item" key={t}>{t.trim()}</p>
                  ))
                : <p className="bbp-arch-item">Not set</p>}
            </div>
            <div>
              {assessment.homeCareGuidance && <p className="bbp-arch-item">{assessment.homeCareGuidance}</p>}
              {mode === "owner" ? (
                <div style={{ marginTop: 12 }}>
                  <CompressionGarmentCard
                    assessmentId={assessment.id}
                    recommended={assessment.compressionGarmentRecommended}
                    hoursPerDay={assessment.compressionGarmentHoursPerDay}
                    duration={assessment.compressionGarmentDuration}
                    durationUnit={assessment.compressionGarmentDurationUnit}
                    note={assessment.compressionGarmentNote}
                  />
                </div>
              ) : (
                assessment.compressionGarmentRecommended && (
                  <div className="cg-card" style={{ marginTop: 12 }}>
                    <p className="cah-appt-title" style={{ margin: 0 }}>Compression Garment</p>
                    <p className="pjic-status-active" style={{ margin: "4px 0 0" }}>Recommended ✓</p>
                    <p className="pay-history-meta" style={{ marginTop: 2 }}>
                      {assessment.compressionGarmentHoursPerDay ? `${assessment.compressionGarmentHoursPerDay} hours per day` : ""}
                      {assessment.compressionGarmentDuration ? ` · ${assessment.compressionGarmentDuration} ${assessment.compressionGarmentDurationUnit}` : ""}
                    </p>
                    {assessment.compressionGarmentNote && (
                      <p className="pay-history-meta" style={{ marginTop: 4, fontStyle: "italic" }}>&quot;{assessment.compressionGarmentNote}&quot;</p>
                    )}
                  </div>
                )
              )}
            </div>
          </div>
        </div>

        {/* 06 — Why This System Was Selected (real specialist validation notes) */}
        <div data-bp-tab="system" className="bbp-card bbp-panel bp-tex-glass">
          <p className="bbp-panel-title">
            <span className="bbp-section-num">06</span> <span className="bbp-section-div">|</span> why this system was selected
          </p>
          {assessment.validationNotes ? (
            <>
              <p className="bbp-quote">&ldquo;{assessment.validationNotes}&rdquo;</p>
              <p className="bbp-quote-sign">— {assessment.validatedById ? "Specialist on file" : "BSS"}</p>
            </>
          ) : assessment.bodyType ? (
            <p className="bbp-quote">&ldquo;{getBodyTypeRationale(assessment.bodyType)}&rdquo;</p>
          ) : (
            <EmptyState title="not documented yet." sub="Validation notes appear here once the specialist confirms the strategy." />
          )}
        </div>
      </div>

      {/* ---------- Photo Gallery (real PhotoType slots + genuine before/after) ---------- */}
      <div data-bp-tab="photos" style={{ marginBottom: 40 }}>
        <SectionLabel num="08" title="Photo Gallery" right="consistent · clear · comparable" />
        <div className="bbp-photo-grid">
          {photoTiles.map(({ type, label, url }) => (
            <div className="bbp-photo-card" key={type}>
              <div className="bbp-photo-frame">
                {url ? (
                  <img src={url} alt={label} />
                ) : (
                  <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 4 }}>
                    <span style={{ fontSize: 10.5, fontFamily: "var(--sans)", color: "var(--bbp-muted-light)" }}>no photo yet</span>
                  </div>
                )}
              </div>
              <div className="bbp-photo-label-row">
                <span className="bbp-photo-label">{label}</span>
              </div>
            </div>
          ))}
          <div className="bbp-photo-card">
            <div className="bbp-photo-frame" style={{ display: "flex" }}>
              {beforeAfter && beforeUrl && afterUrl ? (
                <>
                  <img src={beforeUrl} alt="Before" style={{ width: "50%" }} />
                  <img src={afterUrl} alt="After" style={{ width: "50%" }} />
                </>
              ) : (
                <div style={{ height: "100%", width: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <span style={{ fontSize: 10.5, fontFamily: "var(--sans)", color: "var(--bbp-muted-light)", textAlign: "center", padding: "0 10px" }}>
                    needs 2+ front photos
                  </span>
                </div>
              )}
            </div>
            <div className="bbp-photo-label-row">
              <span className="bbp-photo-label">Before / After</span>
            </div>
          </div>
        </div>
      </div>

      {/* ---------- Quote / Next Milestone (Progress Preview archived per direction — see comment below) ---------- */}
      <div data-bp-tab="overview" className="bbp-bottom-row bbp-bottom-row-archived" style={{ marginBottom: 40 }}>
        {/* Progress Preview (section 09) archived, not deleted:
        <div className="bbp-card-dark" style={{ padding: 22 }}>
          <p style={{ fontFamily: "var(--sans)", fontSize: 13, marginBottom: 10 }}>
            <span className="bbp-section-num">09</span> <span className="bbp-section-div">|</span> progress preview
          </p>
          {weightSeries.length >= 2 || bodyFatSeries.length >= 2 ? (
            <>
              <MiniLineChart seriesA={weightSeries.map((s) => s.weightKg as number)} seriesB={bodyFatSeries.map((s) => s.bodyFatPercent as number)} />
              <div className="bbp-progress-legend">
                <span className="bbp-legend-item"><span className="bbp-legend-dot" style={{ background: "var(--bbp-gold)" }} /> weight (kg)</span>
                <span className="bbp-legend-item"><span className="bbp-legend-dot" style={{ background: "rgba(241,235,225,0.6)" }} /> body fat (%)</span>
              </div>
            </>
          ) : (
            <p style={{ fontFamily: "var(--sans)", fontSize: 12, color: "rgba(241,235,225,0.6)" }}>
              At least two RENPHO scans are needed to chart progress.
            </p>
          )}
        </div>
        */}

        <div className="bbp-card-dark bbp-quote-card">
          <p style={{ fontFamily: "var(--serif)", fontStyle: "italic", fontSize: 19, lineHeight: 1.35 }}>
            &ldquo;the blueprint is not about perfection. it&rsquo;s about progress with purpose.&rdquo;
          </p>
        </div>

        <div className="bbp-card bbp-panel bp-tex-taupe">
          <p className="bbp-panel-title" style={{ marginBottom: 14 }}>
            <span className="bbp-section-num">10</span> <span className="bbp-section-div">|</span> next milestone
          </p>
          {/* Honest substitution: no numeric fat-loss "goal %" or target date
              exists in the schema. The real next milestone is the next
              scheduled session — same data already computed above for the
              hero completion ring. */}
          <div className="bbp-milestone-ring-wrap">
            <div style={{ width: 64, height: 64, borderRadius: "100%", border: "4px solid var(--bbp-line)", position: "relative", flexShrink: 0 }}>
              <div
                style={{
                  position: "absolute", inset: 0, borderRadius: "100%",
                  background: `conic-gradient(var(--bbp-gold-dark) ${completionPercent ?? 0}%, transparent 0)`,
                  mask: "radial-gradient(circle, transparent 58%, black 60%)",
                  WebkitMask: "radial-gradient(circle, transparent 58%, black 60%)",
                }}
              />
              <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "var(--serif)", fontSize: 15 }}>
                {completionPercent !== null ? `${completionPercent}%` : "—"}
              </div>
            </div>
            <div>
              <p className="bbp-milestone-copy">
                {nextAppointment ? "Next session" : "No session scheduled"}
              </p>
              <p style={{ fontFamily: "var(--sans)", fontSize: 11, color: "var(--bbp-muted)", marginTop: 2 }}>
                {nextAppointment ? `${formatDateInTimezone(nextAppointment.startsAt, timezone)} · ${formatTimeInTimezone(nextAppointment.startsAt, timezone)}` : "Schedule the next session to set a milestone"}
              </p>
              {nextAppointment && mode === "owner" && (
                <AppointmentQuickEdit
                  appointmentId={nextAppointment.id}
                  clientId={clientId}
                  clientName={`${client.firstName} ${client.lastName}`}
                  startsAt={nextAppointment.startsAt.toISOString()}
                  timeLabel={formatTimeInTimezone(nextAppointment.startsAt, timezone)}
                  canEdit
                  address={client.address}
                  city={client.city}
                  locationType={nextAppointment.locationType}
                  className="bbp-composition-cta"
                  buttonStyle={{ display: "inline-flex", width: "auto", marginTop: 8, marginRight: 8, background: "none", border: "1px solid var(--bbp-line)", color: "var(--charcoal)", fontSize: 10 }}
                >
                  edit date &amp; time
                </AppointmentQuickEdit>
              )}
              <Link href="/hub/appointments" className="bbp-composition-cta" style={{ display: "inline-flex", marginTop: 8, color: "var(--charcoal)", borderColor: "var(--bbp-line)", fontSize: 10 }}>
                view plan →
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* ---------- Transformation Journey ---------- */}
      <div data-bp-tab="overview" style={{ marginBottom: 40 }}>
        <SectionLabel num="11" title="Transformation Journey" />
        {journey.length === 0 ? (
          <EmptyState title="no journey events yet." sub="Milestones will appear here as the Blueprint progresses." />
        ) : (
          <ul className="bbp-journey">
            {journey.map((j, i) => (
              <li key={i} className="bbp-journey-item">
                <span className="bbp-journey-marker">
                  <JourneyIcon type={j.type} />
                </span>
                <div className="bbp-journey-body">
                  <p className="bbp-journey-title">{j.label}</p>
                  <p className="bbp-journey-date">{formatDateInTimezone(j.at, timezone)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* ---------- Quick Actions ---------- */}
      <div data-bp-tab="overview" style={{ marginBottom: 40 }}>
        <SectionLabel num="12" title="Quick Actions" />
        <div className="bbp-actions-grid">
          {(mode === "owner"
            ? [
                { href: "/hub/appointments", icon: "calendar" as const, title: "Schedule Session", desc: "Book the next treatment" },
                { href: "/hub/payments", icon: "card" as const, title: "Record Payment", desc: "Log a new payment" },
                { href: `/hub/clients/${clientId}?tab=documents`, icon: "doc" as const, title: "Upload Documents", desc: "Add a signed form or receipt" },
                { href: `/hub/clients/${clientId}?tab=messages`, icon: "mail" as const, title: "Message Client", desc: "Real in-system conversation" },
              ]
            : [
                { href: "/portal/appointments", icon: "calendar" as const, title: "Appointments", desc: "View your schedule" },
                { href: "/portal/photos", icon: "camera" as const, title: "Progress Photos", desc: "See your transformation" },
                { href: "/portal/rewards", icon: "star" as const, title: "Rewards", desc: "Your points & perks" },
              ]
          ).map((action, i) => (
            <Link
              key={action.title}
              href={action.href}
              className={`bbp-action-card ${["bp-tex-taupe", "bp-tex-cream", "bp-tex-olive"][i % 3]}`}
            >
              <span className="bbp-action-icon">
                <QuickActionIcon name={action.icon} />
              </span>
              <span className="bbp-action-title">{action.title}</span>
              <span className="bbp-action-desc">{action.desc}</span>
            </Link>
          ))}
        </div>
      </div>

      <div className="bbp-footer">
        <TargetMarkIcon size={28} />
        <p className="bbp-footer-tagline">the blueprint is only the beginning.</p>
        <p className="bbp-footer-brand">science. strategy. transformation.</p>
      </div>
    </div>
  );
}

/** Dependency-free inline SVG line chart — no charting library installed
 * in this project, so this avoids adding one for a single chart. Purely
 * presentational; both series are real RENPHO history passed in above. */
function MiniLineChart({ seriesA, seriesB }: { seriesA: number[]; seriesB: number[] }) {
  const width = 100;
  const height = 100;
  const toPoints = (series: number[]) => {
    if (series.length < 2) return "";
    const min = Math.min(...series);
    const max = Math.max(...series);
    const range = max - min || 1;
    return series
      .map((v, i) => {
        const x = (i / (series.length - 1)) * width;
        const y = height - ((v - min) / range) * height;
        return `${x},${y}`;
      })
      .join(" ");
  };
  return (
    <svg viewBox={`0 0 ${width} ${height}`} style={{ width: "100%", height: 150 }} preserveAspectRatio="none">
      {seriesA.length >= 2 && (
        <polyline points={toPoints(seriesA)} fill="none" stroke="var(--bbp-gold)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
      )}
      {seriesB.length >= 2 && (
        <polyline points={toPoints(seriesB)} fill="none" stroke="rgba(241,235,225,0.6)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
      )}
    </svg>
  );
}
