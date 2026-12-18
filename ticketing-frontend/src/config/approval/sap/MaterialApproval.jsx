import { showConfirmation, showNotification } from "../../../utils/notification";
import { DEFAULT_MATERIAL_FORM } from "../../../components/sap/MaterialFormFields";

/* =========================================================
   MATERIAL APPROVAL CONFIGURATION
========================================================= */

export const materialApproval = {
  getDefaultForm: () => DEFAULT_MATERIAL_FORM,

  getMaterialType(submission) {
    return String(submission?.form_data?.materialType ?? "")
      .trim()
      .toUpperCase();
  },

  getRole(status, materialType) {
    switch (status) {
      case "REVIEW_DIV_HEAD":
        return "division_head";
      case "APPROVED_DIV_HEAD":
      case "REVISION_ACCOUNTING":
        return ["YPRO", "ZCOM"].includes(materialType) ? "accounting" : "pic";
      case "APPROVED_ACCOUNTING_HEAD":
      case "WAITING_PIC":
        return "pic";
      default:
        return null;
    }
  },

  hasAccountingSaved(submission, materialType) {
    const data = submission?.form_data || {};
    const history = submission?.approval_history || [];
    const hasHistory = history.some(
      (item) =>
        ["ACCOUNTING_FILL", "ACCOUNTING_REFILL"].includes(item.step) &&
        ["FILLED", "REFILLED"].includes(item.action),
    );
    if (materialType === "YPRO")
      return Boolean(String(data.glAccount ?? "").trim()) && hasHistory;
    if (materialType === "ZCOM") {
      const hasRecon = Boolean(String(data.reconAccount ?? "").trim());
      const hasAccAssign = Boolean(
        String(data.accAssignementGroup ?? "").trim(),
      );
      return (hasRecon || hasAccAssign) && hasHistory;
    }
    return false;
  },

  getAccountingPayload(formData, materialType) {
    if (materialType === "YPRO") {
      const glAccount = String(formData.glAccount ?? "").trim();
      return glAccount
        ? { payload: { glAccount } }
        : { error: "The GL Account field is required." };
    }
    if (materialType === "ZCOM") {
      const accAssignementGroup = String(
        formData.accAssignementGroup ?? "",
      ).trim();
      const reconAccount = String(formData.reconAccount ?? "").trim();

      if (!accAssignementGroup && !reconAccount) {
        return {
          error:
            "Please fill at least one of Acct. Assignement Group or Recon Account.",
        };
      }

      return {
        payload: {
          accAssignementGroup,
          reconAccount,
        },
      };
    }
    return {
      error:
        "Accounting Staff entries are required only for YPRO and ZCOM material types.",
    };
  },

  getResolveInfo(formData, submission) {
    const requestType =
      submission?.form_data?.requestType || formData.requestType;
    const code = String(formData.materialCode).trim();
    if (requestType === "New" && !code)
      return { error: "The Material Code is required." };
    return { code, isVendor: false, isMaterial: true };
  },
};

/* =========================================================
   MATERIAL APPROVAL ACTIONS
========================================================= */

export function createMaterialActions(context) {
  const {
    approvalApi,
    isMaterialSubmission,
    submission,
    processing,
    setProcessing,
    setActionError,
    formLogic,
    formData,
    materialType,
    hasAccountingSaved,
    loadDetail,
    navigate,
    primaryButton,
    rejectButton,
    revisionButton,
    openRejectModal,
    openRevisionModal,
  } = context;

  const handleMaterialAction = async (action) => {
    if (!isMaterialSubmission) return;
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

        case "fill-accounting": {
          const result = formLogic?.getAccountingPayload(
            formData,
            materialType,
          );

          if (!result) {
            setActionError(
              "The accounting rules for this form have not yet been configured.",
            );
            return;
          }

          if (result.error) {
            setActionError(result.error);
            return;
          }

          const confirmed = await showConfirmation({
            icon: "question",
            title: "Save Accounting Data?",
            text: `Are you sure you want to save accounting data for request ${submission.number}?`,
            confirmButtonText: "Yes, Save",
            cancelButtonText: "Cancel",
          });

          if (!confirmed) return;

          response = await approvalApi.fillAccounting(
            submission.id,
            result.payload,
            "",
          );
          break;
        }

        case "approve-accounting": {
          if (!hasAccountingSaved) {
            setActionError("Accounting data must be saved first.");
            return;
          }

          response = await approvalApi.approveAccountingHead(submission.id, "");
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
            type: "material",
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

  const renderMaterialActionButtons = () => {
    if (!isMaterialSubmission || !submission) return null;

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
            onClick={() => handleMaterialAction("approve-divhead")}
            disabled={processing}
          >
            {processing ? "Processing..." : "Approve"}
          </button>
        </div>
      );
    }

    if (
      currentStatus === "APPROVED_DIV_HEAD" &&
      !["YPRO", "ZCOM"].includes(materialType)
    ) {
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
            onClick={() => handleMaterialAction("resolve")}
            disabled={processing}
          >
            {processing ? "Processing..." : "Resolve"}
          </button>
        </div>
      );
    }

    if (
      [
        "APPROVED_DIV_HEAD",
        "REVISION_ACCOUNTING",
        "REVIEW_ACCOUNTING_HEAD",
      ].includes(currentStatus)
    ) {
      return (
        <div className="mt-6 flex flex-row items-center justify-end gap-2 border-t border-slate-100 pt-4">
          {["APPROVED_DIV_HEAD", "REVISION_ACCOUNTING"].includes(
            currentStatus,
          ) && (
            <button
              type="submit"
              className={primaryButton}
              onClick={() => handleMaterialAction("fill-accounting")}
              disabled={processing}
            >
              {processing ? "Saving..." : "Save"}
            </button>
          )}

          {currentStatus === "REVIEW_ACCOUNTING_HEAD" && (
            <>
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
                onClick={() => handleMaterialAction("approve-accounting")}
                disabled={processing || !hasAccountingSaved}
              >
                {processing ? "Processing..." : "Approve"}
              </button>
            </>
          )}
        </div>
      );
    }

    if (["APPROVED_ACCOUNTING_HEAD", "WAITING_PIC"].includes(currentStatus)) {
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
            onClick={() => handleMaterialAction("resolve")}
            disabled={processing}
          >
            {processing ? "Processing..." : "Resolve"}
          </button>
        </div>
      );
    }

    return null;
  };

  return { handleMaterialAction, renderMaterialActionButtons };
}
