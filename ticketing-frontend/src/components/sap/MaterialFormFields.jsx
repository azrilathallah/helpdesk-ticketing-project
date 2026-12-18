import ChoiceGroup from "../ChoiceGroup";
import AttachmentField from "../AttachmentField";
import { Field, ReadOnlyField } from "../FormField";

export const DEFAULT_MATERIAL_FORM = {
  requestType: "New",
  materialCode: "",

  industrySector: "I",
  materialType: "",
  plant: [],
  salesOrganization: [],
  distributionChannel: "",
  storageLocation: "",
  kodeSPMS: "",

  description: "",
  baseUnitofMeasure: "",
  materialGroup: "",

  division: "",
  genItemCatGroup: "",
  tax: "",
  matlStatisGroup: "",
  accAssignementGroup: "",
  reconAccount: "",

  glAccount: "",
};

/* =========================================================
   STYLE HELPERS
========================================================= */

const inputClass =
  "w-full min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500";

function isEditable({ mode, readOnly, approvalRole, field }) {
  if (readOnly) return false;
  if (mode === "create") {
    return !["accAssignementGroup", "reconAccount", "glAccount"].includes(
      field,
    );
  }
  if (mode === "submission") return false;
  if (mode !== "approval") return false;

  if (approvalRole === "accounting") {
    return ["accAssignementGroup", "reconAccount", "glAccount"].includes(field);
  }

  if (approvalRole === "pic") {
    return field === "materialCode";
  }

  return false;
}

/* =========================================================
   SHARED PRESENTATIONAL COMPONENTS
========================================================= */

export function Section({ number, title, children }) {
  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 p-3 sm:px-4">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-blue-600 text-xs font-semibold text-white">
          {number}
        </span>

        <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
      </div>

      <div className="flex flex-col gap-2 sm:gap-3 p-3 sm:p-4">{children}</div>
    </section>
  );
}

/* =========================================================
   MATERIAL FORM
========================================================= */

export default function MaterialFormFields({
  formData,
  setFormData,
  mode = "submission",
  readOnly = false,
  approvalRole = null,
  attachments = [],
  setAttachments,
  existingAttachments = [],
  onMaterialCodeChange,
}) {
  const form = {
    ...DEFAULT_MATERIAL_FORM,
    ...(formData || {}),
  };

  const update = (name, value) => {
    setFormData?.((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const editable = (field) =>
    isEditable({ mode, readOnly, approvalRole, field });

  const isCreateMode = mode === "create";
  const isApprovalMode = mode === "approval";
  const isPIC = isApprovalMode && approvalRole === "pic";
  const isNewRequest = form.requestType === "New";
  const isAccounting = isApprovalMode && approvalRole === "accounting";

  // Kondisi berdasarkan Material Type
  const normalizedMaterialType = String(form.materialType)
    .trim()
    .toUpperCase();
  const isZCOM = normalizedMaterialType === "ZCOM";
  const isZINV = normalizedMaterialType === "ZINV";
  const isYPRO = normalizedMaterialType === "YPRO";
  const isYOMV = normalizedMaterialType === "YOMV";

  const canEditAccountingZcom = isAccounting && !readOnly;
  const hasAccAssignment = Boolean(String(form.accAssignementGroup).trim());
  const hasReconAccount = Boolean(String(form.reconAccount).trim());
  const requireAccAssignment = canEditAccountingZcom && !hasReconAccount;
  const requireReconAccount = canEditAccountingZcom && !hasAccAssignment;

  let sectionNumber = 0;

  const nextSection = () => {
    sectionNumber += 1;
    return sectionNumber;
  };

  return (
    <div className="space-y-5">
      {/* REQUEST TYPE */}
      <Section number={nextSection()} title="Request Type">
        <ChoiceGroup
          label="Request Type"
          groupKey="material_request_type"
          value={form.requestType}
          onChange={(value) => {
            setFormData?.((previous) => ({
              ...previous,
              requestType: value,
              ...(value === "New" ? { materialCode: "" } : {}),
            }));
            if (value === "New") {
              onMaterialCodeChange?.("");
            }
          }}
          required={isCreateMode}
          disabled={!editable("requestType")}
        />

        {isNewRequest && !isPIC ? (
          <ReadOnlyField
            label="Material Code"
            value={form.materialCode || "-"}
          />
        ) : (
          <Field label="Material Code" required={isPIC || isCreateMode}>
            <input
              type="text"
              className={inputClass}
              value={form.materialCode}
              onChange={(event) => {
                const value = event.target.value;
                update("materialCode", value);
                onMaterialCodeChange?.(value);
              }}
              required={isPIC || isCreateMode}
              disabled={!editable("materialCode")}
            />
          </Field>
        )}
      </Section>

      {/* INITIAL SCREEN */}
      <Section number={nextSection()} title="Initial Screen">
        <ChoiceGroup
          label="Industry Sector"
          groupKey="material_industry_sector"
          value={form.industrySector}
          onChange={(value) => update("industrySector", value)}
          required={isCreateMode}
          disabled={!editable("industrySector")}
        />

        <ChoiceGroup
          label="Material Type"
          groupKey="material_type"
          value={form.materialType}
          onChange={(value) => {
            setFormData?.((previous) => ({
              ...previous,
              materialType: value,
            }));
          }}
          required={isCreateMode}
          disabled={!editable("materialType")}
        />

        <ChoiceGroup
          label="Plant"
          groupKey="material_plant"
          value={form.plant}
          onChange={(value) => update("plant", value)}
          checkbox
          required={isCreateMode}
          disabled={!editable("plant")}
        />

        <ChoiceGroup
          label="Sales Organization"
          groupKey="material_sales_organization"
          value={form.salesOrganization}
          onChange={(value) => update("salesOrganization", value)}
          checkbox
          required={isCreateMode && isZCOM}
          disabled={!editable("salesOrganization")}
        />

        <ChoiceGroup
          label="Distribution Channel"
          groupKey="material_distribution_channel"
          value={form.distributionChannel}
          onChange={(value) => update("distributionChannel", value)}
          required={isCreateMode && isZCOM}
          disabled={!editable("distributionChannel")}
        />

        <Field label="Storage Location" required={isCreateMode && isZINV}>
          <input
            type="text"
            className={inputClass}
            value={form.storageLocation}
            onChange={(event) => update("storageLocation", event.target.value)}
            required={isCreateMode && isZINV}
            disabled={!editable("storageLocation")}
          />
        </Field>

        <Field label="Kode SPMS" required={isCreateMode && isYOMV}>
          <input
            type="text"
            className={inputClass}
            value={form.kodeSPMS}
            onChange={(event) => update("kodeSPMS", event.target.value)}
            required={isCreateMode && isYOMV}
            disabled={!editable("kodeSPMS")}
          />
        </Field>
      </Section>

      {/* BASIC DATA */}
      <Section number={nextSection()} title="Basic Data">
        <Field label="Description" required={isCreateMode}>
          <input
            type="text"
            className={inputClass}
            value={form.description}
            onChange={(event) => update("description", event.target.value)}
            required={isCreateMode}
            disabled={!editable("description")}
          />
        </Field>

        <Field label="Base Unit of Measure" required={isCreateMode}>
          <input
            type="text"
            className={inputClass}
            value={form.baseUnitofMeasure}
            onChange={(event) =>
              update("baseUnitofMeasure", event.target.value)
            }
            required={isCreateMode}
            disabled={!editable("baseUnitofMeasure")}
          />
        </Field>

        <ChoiceGroup
          label="Material Group"
          groupKey="material_group"
          value={form.materialGroup}
          onChange={(value) => update("materialGroup", value)}
          required={isCreateMode}
          disabled={!editable("materialGroup")}
        />
      </Section>

      {/* SALES VIEW */}
      {isZCOM && (
        <Section number={nextSection()} title="Sales View">
          <ChoiceGroup
            label="Division"
            groupKey="material_division"
            value={form.division}
            onChange={(value) => update("division", value)}
            required={isCreateMode}
            disabled={!editable("division")}
          />

          <ChoiceGroup
            label="GenItemCatGroup"
            groupKey="material_genitemcatgroup"
            value={form.genItemCatGroup}
            onChange={(value) => update("genItemCatGroup", value)}
            required={isCreateMode}
            disabled={!editable("genItemCatGroup")}
          />

          <ChoiceGroup
            label="Tax"
            groupKey="material_tax"
            value={form.tax}
            onChange={(value) => update("tax", value)}
            required={isCreateMode}
            disabled={!editable("tax")}
          />

          <ChoiceGroup
            label="Matl. Statis Group"
            groupKey="material_matl_statis_group"
            value={form.matlStatisGroup}
            onChange={(value) => update("matlStatisGroup", value)}
            required={isCreateMode}
            disabled={!editable("matlStatisGroup")}
          />

          <ChoiceGroup
            label="Acct. Assignement Group"
            groupKey="material_acc_assignement_group"
            value={form.accAssignementGroup}
            onChange={(value) => update("accAssignementGroup", value)}
            required={requireAccAssignment}
            disabled={!editable("accAssignementGroup")}
          />

          {canEditAccountingZcom ? (
            <>
              <Field label="Recon Account" required={requireReconAccount}>
                <input
                  type="text"
                  className={inputClass}
                  value={form.reconAccount}
                  onChange={(event) =>
                    update("reconAccount", event.target.value)
                  }
                  required={requireReconAccount}
                  disabled={!editable("reconAccount")}
                />
              </Field>
              <p className="text-[11px] text-slate-500">
                Please fill at least one of Acct. Assignement Group or Recon
                Account (both may be filled).
              </p>
            </>
          ) : (
            <ReadOnlyField label="Recon Account" value={form.reconAccount} />
          )}
        </Section>
      )}

      {/* Accounting Data 1 */}
      {isYPRO && (
        <Section number={nextSection()} title="Accounting Data 1">
          {isAccounting ? (
            <Field label="GL Account" required>
              <input
                type="text"
                className={inputClass}
                value={form.glAccount}
                onChange={(event) => update("glAccount", event.target.value)}
                required
              />
            </Field>
          ) : (
            <ReadOnlyField label="GL Account" value={form.glAccount} />
          )}
        </Section>
      )}

      {/* 6. ATTACHMENT */}
      <Section number={nextSection()} title="Attachment">
        <AttachmentField
          files={attachments}
          existingFiles={existingAttachments}
          onChange={setAttachments}
          disabled={!isCreateMode || readOnly}
          error={form.attachmentError}
        />
      </Section>
    </div>
  );
}
