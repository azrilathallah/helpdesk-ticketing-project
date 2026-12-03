import { showConfirmation, showNotification } from "../../../utils/notification";
import { DEFAULT_USERID_FORM } from "../../../components/sap/UserIdFormFields";

/* =========================================================
   USER ID APPROVAL CONFIGURATION
========================================================= */

export const userIdApproval = {
  getDefaultForm: () => DEFAULT_USERID_FORM,

  getRole(status) {
    switch (status) {
      case "REVIEW_DIV_HEAD":
        return "division_head";
      case "APPROVED_DIV_HEAD":
      case "WAITING_PIC":
        return "pic";
      default:
        return null;
    }
  },

  getResolveInfo(formData, submission) {
    const requestType =
      submission?.form_data?.requestType || formData.requestType;
    const code = String(formData.userIdCode).trim();
    if (requestType === "New" && !code)
      return { error: "The User ID Code is required." };
    return { code, isVendor: false, isMaterial: false, isUserId: true };
  },
};

/* =========================================================
   USER ID APPROVAL ACTIONS
========================================================= */

export function createUserIdActions(context) {
  const {
    approvalApi,
    isUserIdSubmission,
    submission,
    processing,
    setProcessing,
    setActionError,
    formLogic,
    formData,
    loadDetail,
    navigate,
    primaryButton,
    rejectButton,
    revisionButton,
    openRejectModal,
    openRevisionModal,
  } = context;

  const handleUserIdAction = async (action) => {
    if (!isUserIdSubmission) return;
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
        case "approve-divhead": {
          response = await approvalApi.approveDivHead(submission.id, "");
          break;
        }

        case "resolve": {
          const result = formLogic?.getResolveInfo(formData, submission);

          if (!result) {
            setActionError(
              "The resolve rule for this form has not been configured.",
            );
            return;
          }

          if (result.error) {
            setActionError(result.error);
            return;
          }

          const confirmed = await showConfirmation({
            icon: "question",
            title: "Resolve Request?",
            text: `Are you sure you want to resolve request ${submission.number}?`,
            confirmButtonText: "Yes, Resolve",
            cancelButtonText: "Cancel",
          });

          if (!confirmed) return;

          response = await approvalApi.resolve(submission.id, {
            code: result.code,
            type: "userId",
          });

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

  const renderUserIdActionButtons = () => {
    if (!isUserIdSubmission || !submission) return null;

    const currentStatus = submission.status;

    if (currentStatus === "REVIEW_DIV_HEAD") {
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
            onClick={() => handleUserIdAction("approve-divhead")}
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
            type="submit"
            className={primaryButton}
            onClick={() => handleUserIdAction("resolve")}
            disabled={processing}
          >
            {processing ? "Processing..." : "Resolve"}
          </button>
        </div>
      );
    }

    return null;
  };

  return { handleUserIdAction, renderUserIdActionButtons };
}
