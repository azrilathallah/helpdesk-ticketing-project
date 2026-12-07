import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  Check,
  Clock,
  GitBranch,
  Minus,
  Users,
  X,
} from "lucide-react";

function formatShortDate(date) {
  if (!date) return null;
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return null;

  return parsed.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getStepVisuals(status) {
  switch (status) {
    case "completed":
      return {
        circle: "bg-emerald-600 text-white border-emerald-600",
        label: "text-slate-900",
        sub: "text-emerald-700",
        statusText: "Approved",
        lineAfter: "bg-emerald-500",
      };
    case "current":
      return {
        circle:
          "bg-blue-600 text-white border-blue-600 ring-4 ring-blue-100",
        label: "text-blue-700",
        sub: "text-blue-600",
        statusText: "In Progress",
        lineAfter: "bg-slate-200",
      };
    case "revision":
      return {
        circle:
          "bg-orange-500 text-white border-orange-500 ring-4 ring-orange-100",
        label: "text-orange-700",
        sub: "text-orange-600",
        statusText: "Needs Revision",
        lineAfter: "bg-slate-200",
      };
    case "rejected":
      return {
        circle: "bg-red-600 text-white border-red-600 ring-4 ring-red-100",
        label: "text-red-700",
        sub: "text-red-600",
        statusText: "Rejected",
        lineAfter: "bg-slate-200",
      };
    case "cancelled":
      return {
        circle: "bg-red-600 text-white border-red-600 ring-4 ring-red-100",
        label: "text-red-700",
        sub: "text-red-600",
        statusText: "Cancelled",
        lineAfter: "bg-slate-200",
      };
    case "skipped":
      return {
        circle: "bg-slate-100 text-slate-400 border-slate-200",
        label: "text-slate-400",
        sub: "text-slate-400",
        statusText: "Stopped",
        lineAfter: "bg-slate-200",
      };
    default:
      return {
        circle: "bg-white text-slate-400 border-slate-300",
        label: "text-slate-600",
        sub: "text-slate-400",
        statusText: "Waiting",
        lineAfter: "bg-slate-200",
      };
  }
}

function StepIcon({ status, index }) {
  if (status === "completed") {
    return <Check className="h-3.5 w-3.5 stroke-[2.75]" />;
  }
  if (status === "current") {
    return <Clock className="h-3.5 w-3.5 stroke-[2.5]" />;
  }
  if (status === "revision") {
    return <AlertCircle className="h-3.5 w-3.5 stroke-[2.5]" />;
  }
  if (status === "rejected" || status === "cancelled") {
    return <X className="h-3.5 w-3.5 stroke-[2.75]" />;
  }
  if (status === "skipped") {
    return <Minus className="h-3 w-3 stroke-[2.5]" />;
  }

  return <span className="text-[11px] font-bold">{index + 1}</span>;
}

function getSummaryBadge(steps) {
  const total = steps.length;
  const completedCount = steps.filter(
    (step) => step.status === "completed",
  ).length;

  if (steps.some((step) => step.status === "rejected")) {
    return {
      text: "Rejected",
      className: "bg-red-50 text-red-700 ring-red-200/80",
    };
  }
  if (steps.some((step) => step.status === "cancelled")) {
    return {
      text: "Cancelled",
      className: "bg-red-50 text-red-700 ring-red-200/80",
    };
  }
  if (steps.some((step) => step.status === "revision")) {
    return {
      text: "Revision Needed",
      className: "bg-orange-50 text-orange-700 ring-orange-200/80",
    };
  }
  if (completedCount === total && total > 0) {
    return {
      text: `${completedCount}/${total} Completed`,
      className: "bg-emerald-50 text-emerald-700 ring-emerald-200/80",
    };
  }

  return {
    text: `${completedCount}/${total} Completed`,
    className: "bg-blue-50 text-blue-700 ring-blue-200/80",
  };
}

export default function ApprovalStepper({ steps = [] }) {
  const [activePopover, setActivePopover] = useState(null);
  const [pinnedKey, setPinnedKey] = useState(null);
  const popoverRef = useRef(null);
  const closeTimerRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(event.target) &&
        !event.target.closest("[data-stepper-trigger]")
      ) {
        setPinnedKey(null);
        setActivePopover(null);
      }
    };

    const handleScrollOrResize = () => {
      setPinnedKey(null);
      setActivePopover(null);
    };

    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  if (!Array.isArray(steps) || steps.length === 0) {
    return null;
  }

  const summary = getSummaryBadge(steps);

  const openPopoverFor = (step, triggerElement, pin = false) => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    const rect = triggerElement.getBoundingClientRect();
    const popoverWidth = 256;
    const viewportWidth = window.innerWidth;

    let left = rect.left + rect.width / 2 - popoverWidth / 2;
    left = Math.max(12, Math.min(left, viewportWidth - popoverWidth - 12));

    const top = rect.bottom + 8;

    setActivePopover({ step, top, left });
    if (pin) {
      setPinnedKey(step.key);
    }
  };

  const scheduleClose = () => {
    if (pinnedKey) return;
    closeTimerRef.current = setTimeout(() => {
      setActivePopover(null);
    }, 120);
  };

  const cancelClose = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const handleTogglePin = (step, event) => {
    event.stopPropagation();
    if (pinnedKey === step.key) {
      setPinnedKey(null);
      setActivePopover(null);
    } else {
      openPopoverFor(step, event.currentTarget, true);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 sm:px-5">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-blue-50 text-blue-600 ring-1 ring-blue-100">
            <GitBranch className="h-3.5 w-3.5" />
          </div>
          <h2 className="text-xs font-bold tracking-tight text-slate-800 sm:text-sm">
            Approval Flow
          </h2>
        </div>

        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${summary.className}`}
        >
          {summary.text}
        </span>
      </div>

      {/* Horizontal Stepper */}
      <div className="overflow-x-auto px-4 py-3 sm:px-5">
        <ol className="flex min-w-max items-start">
          {steps.map((step, index) => {
            const visuals = getStepVisuals(step.status);
            const isFirst = index === 0;
            const isLast = index === steps.length - 1;
            const prevCompleted =
              !isFirst && steps[index - 1].status === "completed";

            const approvers = Array.isArray(step.approvers)
              ? step.approvers
              : [];
            const hasActor = Boolean(step.acted_by?.name);
            const primaryName = hasActor
              ? step.acted_by.name
              : approvers[0]?.name || "-";
            const extraCount = !hasActor && approvers.length > 1
              ? approvers.length - 1
              : 0;
            const actedTime = formatShortDate(step.acted_at);

            const hasPopoverInfo =
              hasActor || approvers.length > 0;

            return (
              <li
                key={step.key || index}
                className="flex min-w-30 flex-1 flex-col items-center text-center"
              >
                {/* Circle + Connector Row */}
                <div className="relative flex w-full items-center justify-center">
                  {/* Left connector */}
                  <div
                    className={`h-0.5 flex-1 transition-colors ${
                      isFirst
                        ? "bg-transparent"
                        : prevCompleted
                          ? "bg-emerald-500"
                          : "bg-slate-200"
                    }`}
                  />

                  {/* Node Circle */}
                  <div
                    className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-all ${visuals.circle}`}
                  >
                    <StepIcon status={step.status} index={index} />
                  </div>

                  {/* Right connector */}
                  <div
                    className={`h-0.5 flex-1 transition-colors ${
                      isLast ? "bg-transparent" : visuals.lineAfter
                    }`}
                  />
                </div>

                <div className="flex w-full flex-col items-center px-1.5">
                  {/* Role Label */}
                  <p
                    className={`mt-1.5 max-w-36 truncate text-[11px] font-bold leading-tight sm:text-xs ${visuals.label}`}
                    title={step.label}
                  >
                    {step.label}
                  </p>

                  {/* Approver / Actor Name */}
                  {hasPopoverInfo ? (
                    <button
                      type="button"
                      data-stepper-trigger
                      onMouseEnter={(event) => {
                        if (!pinnedKey) {
                          openPopoverFor(step, event.currentTarget, false);
                        }
                      }}
                      onMouseLeave={scheduleClose}
                      onClick={(event) => handleTogglePin(step, event)}
                      className="mt-0.5 inline-flex max-w-36 items-center justify-center gap-1 rounded-md px-1 py-0.5 text-[11px] text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none"
                    >
                      <span className="truncate">{primaryName}</span>
                      {extraCount > 0 && (
                        <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-px text-[10px] font-semibold text-blue-600 ring-1 ring-slate-200">
                          +{extraCount}
                        </span>
                      )}
                    </button>
                  ) : (
                    <p className="mt-0.5 max-w-36 truncate text-[11px] text-slate-400">
                      -
                    </p>
                  )}

                  {/* Timestamp or Status Sub-label */}
                  <p className={`text-[10px] font-medium leading-tight ${visuals.sub}`}>
                    {actedTime || visuals.statusText}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Floating Popover via Portal */}
      {activePopover &&
        createPortal(
          <div
            ref={popoverRef}
            onMouseEnter={cancelClose}
            onMouseLeave={scheduleClose}
            style={{
              position: "fixed",
              top: `${activePopover.top}px`,
              left: `${activePopover.left}px`,
              width: "256px",
              zIndex: 300,
            }}
            className="rounded-xl border border-slate-200 bg-white p-3 text-left shadow-lg ring-1 ring-slate-900/5"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-slate-900">
                  {activePopover.step.label}
                </p>
                <p className="text-[10px] font-medium text-slate-500">
                  {activePopover.step.acted_by?.name
                    ? activePopover.step.status === "rejected"
                      ? "Rejected by"
                      : activePopover.step.status === "cancelled"
                        ? "Cancelled by"
                        : "Processed by"
                    : "Approver(s)"}
                </p>
              </div>
              {pinnedKey && (
                <button
                  type="button"
                  onClick={() => {
                    setPinnedKey(null);
                    setActivePopover(null);
                  }}
                  aria-label="Close"
                  className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {activePopover.step.acted_by?.name ? (
              <div className="mt-2 space-y-1">
                <p className="text-xs font-semibold text-slate-800">
                  {activePopover.step.acted_by.name}
                </p>
                {activePopover.step.acted_by.email && (
                  <p className="truncate text-[11px] text-slate-500">
                    {activePopover.step.acted_by.email}
                  </p>
                )}
                {activePopover.step.acted_at && (
                  <p className="text-[11px] text-emerald-700">
                    {formatShortDate(activePopover.step.acted_at)}
                  </p>
                )}
              </div>
            ) : (
              <ul className="mt-2 max-h-44 space-y-1.5 overflow-y-auto">
                {(activePopover.step.approvers || []).map((person, index) => (
                  <li
                    key={person.email || person.name || index}
                    className="flex items-start gap-2 rounded-lg bg-slate-50 px-2 py-1.5"
                  >
                    <Users className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-800">
                        {person.name}
                      </p>
                      {person.email && person.email !== person.name && (
                        <p className="truncate text-[10px] text-slate-500">
                          {person.email}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>,
          document.body,
        )}
    </section>
  );
}
