import { showConfirmation, showNotification } from "../../../utils/notification";
import { DEFAULT_GL_FORM } from "../../../components/sap/GLFormFields";

/* =========================================================
   GL APPROVAL CONFIGURATION
========================================================= */

export const glApproval = {
  getDefaultForm: () => DEFAULT_GL_FORM,

  getRole(status) {
    switch (status) {
      case "REVIEW_ACC_DEPT_HEAD":
        return "accounting_dept_head";
      case "APPROVED_ACC_DEPT_HEAD":
        return "accounting";
      case "APPROVED_ACCOUNTING_HEAD":
        return "division_head";
      case "APPROVED_DIV_HEAD":
      case "WAITING_PIC":
        return "pic";
      default:
        return null;
    }
  },
};

/* =========================================================
   GL APPROVAL ACTIONS
========================================================= */

export function createGLActions(context) {
  const {
    approvalApi,
    isGLSubmission,
    submission,
    processing,
    setProcessing,
    setActionError,
    loadDetail,
    navigate,
    primaryButton,
    rejectButton,
    revisionButton,
    openRejectModal,
    openRevisionModal,
  } = context;

  const handleGLAction = async (action) => {
    if (!isGLSubmission) return;
    if (!submission || processing) return;

    if (action.startsWith("approve-")) {
      const confirmed = await showConfirmation({
        icon: "question",
        title: "Approve Request?",
        text: `Are you sure you want to approve request ${submission.number}?`,
        confirmButtonText: "Yes, Approve",
        cancelButtonText: "Cancel",
      });

      if (!confirmed) return;
    }

    try {
      setProcessing(true);
      setActionError("");

      let response;

      switch (action) {
        case "approve-acc-depthead": {
          response = await approvalApi.approveAccDeptHead(submission.id, "");
          break;
        }

        case "approve-accounting": {
          response = await approvalApi.approveAccountingHead(submission.id, "");
          break;
        }

        case "approve-divhead": {
          response = await approvalApi.approveDivHead(submission.id, "");
          break;
        }

        case "resolve": {
          const confirmed = await showConfirmation({
            icon: "question",
            title: "Resolve Request?",
            text: `Are you sure you want to resolve request ${submission.number}?`,
            confirmButtonText: "Yes, Resolve",
            cancelButtonText: "Cancel",
          });

          if (!confirmed) return;

          response = await approvalApi.resolve(submission.id);

          showNotification({
            icon: "success",
            title: "Resolved",
            text:
              response?.data?.message ||
              "The request was successfully resolved.",
          });

          await loadDetail?.();
          return;
        }

        default:
          return;
      }

      showNotification({
        icon: "success",
        title: "Success",
        text:
          response?.data?.message || "The action was successfully completed.",
      });

      navigate("/approval");
    } catch (err) {
      console.error(err);

      setActionError(err.response?.data?.message || "The action failed.");
    } finally {
      setProcessing(false);
    }
  };

  const renderGLActionButtons = () => {
    if (!isGLSubmission || !submission) return null;

    const currentStatus = submission.status;

    if (currentStatus === "REVIEW_ACC_DEPT_HEAD") {
      return (
        <div className="mt-6 flex flex-row items-center justify-end gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            className={rejectButton}
            onClick={openRejectModal}
            disabled={processing}
          >
            Reject
          </button>

          <button
            type="button"
            className={revisionButton}
            onClick={openRevisionModal}
            disabled={processing}
          >
            Revision
          </button>

          <button
            type="button"
            className={primaryButton}
            onClick={() => handleGLAction("approve-acc-depthead")}
            disabled={processing}
          >
            {processing ? "Processing..." : "Approve"}
          </button>
        </div>
      );
    }

    if (currentStatus === "APPROVED_ACC_DEPT_HEAD") {
      return (
        <div className="mt-6 flex flex-row items-center justify-end gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            className={rejectButton}
            onClick={openRejectModal}
            disabled={processing}
          >
            Reject
          </button>

          <button
            type="button"
            className={revisionButton}
            onClick={openRevisionModal}
            disabled={processing}
          >
            Revision
          </button>

          <button
            type="button"
            className={primaryButton}
            onClick={() => handleGLAction("approve-accounting")}
            disabled={processing}
          >
            {processing ? "Processing..." : "Approve"}
          </button>
        </div>
      );
    }

    if (currentStatus === "APPROVED_ACCOUNTING_HEAD") {
      return (
        <div className="mt-6 flex flex-row items-center justify-end gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            className={rejectButton}
            onClick={openRejectModal}
            disabled={processing}
          >
            Reject
          </button>

          <button
            type="button"
            className={revisionButton}
            onClick={openRevisionModal}
            disabled={processing}
          >
            Revision
          </button>

          <button
            type="button"
            className={primaryButton}
            onClick={() => handleGLAction("approve-divhead")}
            disabled={processing}
          >
            {processing ? "Processing..." : "Approve"}
          </button>
        </div>
      );
    }

    if (["APPROVED_DIV_HEAD", "WAITING_PIC"].includes(currentStatus)) {
      return (
        <div className="mt-6 flex flex-row items-center justify-end gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            className={revisionButton}
            onClick={openRevisionModal}
            disabled={processing}
          >
            Revision
          </button>

          <button
            type="button"
            className={primaryButton}
            onClick={() => handleGLAction("resolve")}
            disabled={processing}
          >
            {processing ? "Processing..." : "Resolve"}
          </button>
        </div>
      );
    }

    return null;
  };

  return { handleGLAction, renderGLActionButtons };
}
