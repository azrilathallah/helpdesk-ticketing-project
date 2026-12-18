import { showConfirmation, showNotification } from "../../../utils/notification";
import { DEFAULT_CUSTOMER_FORM } from "../../../components/sap/CustomerFormFields";

/* =========================================================
   CUSTOMER APPROVAL CONFIGURATION
========================================================= */

export const customerApproval = {
  getDefaultForm: () => DEFAULT_CUSTOMER_FORM,

  getRole(status) {
    switch (status) {
      case "REVIEW_DIV_HEAD":
        return "division_head";
      case "APPROVED_DIV_HEAD":
      case "REVISION_ACCOUNTING":
        return "accounting";
      case "APPROVED_ACCOUNTING_HEAD":
      case "REVISION_TAX":
        return "tax";
      case "APPROVED_TAX_HEAD":
      case "WAITING_PIC":
        return "pic";
      default:
        return null;
    }
  },

  hasAccountingSaved(submission) {
    const data = submission?.form_data || {};
    const history = submission?.approval_history || [];
    const hasHistory = history.some(
      (item) =>
        ["ACCOUNTING_FILL", "ACCOUNTING_REFILL"].includes(item.step) &&
        ["FILLED", "REFILLED"].includes(item.action),
    );
    return (
      Boolean(
        data.accountGroup &&
        data.reconAccount &&
        data.sortKey &&
        data.toleranceGroup,
      ) || hasHistory
    );
  },

  getAccountingPayload(formData) {
    const payload = {
      accountGroup: formData.accountGroup,
      reconAccount: formData.reconAccount,
      sortKey: formData.sortKey,
      toleranceGroup: formData.toleranceGroup,
    };
    if (
      !payload.accountGroup ||
      !payload.reconAccount ||
      !payload.sortKey ||
      !payload.toleranceGroup
    ) {
      return {
        error: "All Accounting fields must be filled in before saving.",
      };
    }
    return { payload };
  },

  hasTaxSaved(submission) {
    if (!submission) return false;

    const data = submission.form_data || {};
    const history = submission.approval_history || [];
    const hasHistory = history.some(
      (item) =>
        ["TAX_FILL", "TAX_REFILL"].includes(item.step) &&
        ["FILLED", "REFILLED"].includes(item.action),
    );

    return (
      (Array.isArray(data.witholdingTax) && data.witholdingTax.length > 0) ||
      hasHistory
    );
  },

  getTaxPayload(formData) {
    const witholdingTax = Array.isArray(formData.witholdingTax)
      ? formData.witholdingTax
      : [];

    if (witholdingTax.length === 0) {
      return { error: "Select at least one withholding tax before saving." };
    }

    return { payload: { witholdingTax } };
  },

  getResolveInfo(formData, submission) {
    const requestType =
      submission?.form_data?.requestType || formData.requestType;
    const code = String(formData.customerCode).trim();
    if (requestType === "New" && !code)
      return { error: "The Customer Code is required." };
    return { code, isVendor: false, isMaterial: false };
  },
};

/* =========================================================
   CUSTOMER APPROVAL ACTIONS
========================================================= */

export function createCustomerActions(context) {
  const {
    approvalApi,
    isCustomerSubmission,
    submission,
    processing,
    setProcessing,
    setActionError,
    formLogic,
    formData,
    hasAccountingSaved,
    hasTaxSaved,
    loadDetail,
    navigate,
    primaryButton,
    rejectButton,
    revisionButton,
    openRejectModal,
    openRevisionModal,
  } = context;

  const handleCustomerAction = async (action) => {
    if (!isCustomerSubmission) return;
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
          const result = formLogic?.getAccountingPayload(formData);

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

        case "fill-tax": {
          const result = formLogic?.getTaxPayload(formData);

          if (!result) {
            setActionError(
              "The tax rules for this form have not yet been configured.",
            );
            return;
          }

          if (result.error) {
            setActionError(result.error);
            return;
          }

          const confirmed = await showConfirmation({
            icon: "question",
            title: "Save Tax Data?",
            text: `Are you sure you want to save tax data for request ${submission.number}?`,
            confirmButtonText: "Yes, Save",
            cancelButtonText: "Cancel",
          });

          if (!confirmed) return;

          response = await approvalApi.fillTax(
            submission.id,
            result.payload,
            "",
          );
          break;
        }

        case "approve-tax": {
          if (!hasTaxSaved) {
            setActionError("Tax data must be saved first.");
            return;
          }

          response = await approvalApi.approveTaxHead(submission.id, "");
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
            type: "customer",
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

  const renderCustomerActionButtons = () => {
    if (!isCustomerSubmission || !submission) return null;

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
            onClick={() => handleCustomerAction("approve-divhead")}
            disabled={processing}
          >
            {processing ? "Processing..." : "Approve"}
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
              onClick={() => handleCustomerAction("fill-accounting")}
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
                onClick={() => handleCustomerAction("approve-accounting")}
                disabled={processing || !hasAccountingSaved}
              >
                {processing ? "Processing..." : "Approve"}
              </button>
            </>
          )}
        </div>
      );
    }

    if (
      ["APPROVED_ACCOUNTING_HEAD", "REVISION_TAX", "REVIEW_TAX_HEAD"].includes(
        currentStatus,
      )
    ) {
      return (
        <div className="mt-6 flex flex-row items-center justify-end gap-2 border-t border-slate-100 pt-4">
          {["APPROVED_ACCOUNTING_HEAD", "REVISION_TAX"].includes(
            currentStatus,
          ) && (
            <button
              type="submit"
              className={primaryButton}
              onClick={() => handleCustomerAction("fill-tax")}
              disabled={processing}
            >
              {processing ? "Saving..." : "Save"}
            </button>
          )}

          {currentStatus === "REVIEW_TAX_HEAD" && (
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
                onClick={() => handleCustomerAction("approve-tax")}
                disabled={processing || !hasTaxSaved}
              >
                {processing ? "Processing..." : "Approve"}
              </button>
            </>
          )}
        </div>
      );
    }

    if (["APPROVED_TAX_HEAD", "WAITING_PIC"].includes(currentStatus)) {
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
            onClick={() => handleCustomerAction("resolve")}
            disabled={processing}
          >
            {processing ? "Processing..." : "Resolve"}
          </button>
        </div>
      );
    }

    return null;
  };

  return { handleCustomerAction, renderCustomerActionButtons };
}
