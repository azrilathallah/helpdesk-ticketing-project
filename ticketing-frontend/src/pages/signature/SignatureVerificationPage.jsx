import { useEffect, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { Check, Loader2, X } from "lucide-react";
import { signatureApi } from "../../api/signature";

function InfoRow({ label, value }) {
  return (
    <div className="flex justify-between gap-3 text-[13.5px]">
      <span className="shrink-0 text-slate-500">{label}</span>
      <span className="wrap-break-word text-right font-semibold text-slate-900">
        {value || "-"}
      </span>
    </div>
  );
}

export default function SignatureVerificationPage() {
  const { submission, role } = useParams();
  const { search } = useLocation();
  const hasParams = Boolean(submission && role);
  const requestKey = `${submission ?? ""}|${role ?? ""}|${search}`;
  const [result, setResult] = useState(null);

  useEffect(() => {
    const previousTitle = document.title;
    document.title =
      "Digital Signature Verification - PT. Infrastruktur Bisnis Sejahtera";
    return () => {
      document.title = previousTitle;
    };
  }, []);

  useEffect(() => {
    if (!hasParams) return;

    let active = true;

    signatureApi
      .verify(submission, role, search)
      .then(({ data }) => {
        if (!active) return;

        if (data?.is_valid) {
          setResult({
            key: requestKey,
            isValid: true,
            signer: data.signer ?? {},
            document: data.document ?? {},
            errorMessage: "",
          });
        } else {
          setResult({
            key: requestKey,
            isValid: false,
            signer: null,
            document: null,
            errorMessage:
              data?.error_message || "Invalid digital signature.",
          });
        }
      })
      .catch((err) => {
        if (!active) return;
        setResult({
          key: requestKey,
          isValid: false,
          signer: null,
          document: null,
          errorMessage:
            err.response?.data?.error_message ||
            err.response?.data?.message ||
            "Unable to verify digital signature. Please try again.",
        });
      });

    return () => {
      active = false;
    };
  }, [hasParams, requestKey, submission, role, search]);

  const state = !hasParams
    ? {
        loading: false,
        isValid: false,
        signer: null,
        document: null,
        errorMessage: "Invalid verification link.",
      }
    : result?.key === requestKey
      ? { loading: false, ...result }
      : {
          loading: true,
          isValid: false,
          signer: null,
          document: null,
          errorMessage: "",
        };

  const logoSrc = `${import.meta.env.BASE_URL}icon/logo-ibsw.png`;

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-3.5 py-5 text-slate-900">
      <div className="w-full max-w-120 overflow-hidden rounded-[14px] border border-slate-200 bg-white shadow-[0_10px_30px_rgba(15,23,42,0.08)]">
        <header className="flex items-center gap-3 bg-[#4f6272] px-5.5 py-4.5 text-white">
          <img
            src={logoSrc}
            alt="IBS Logo"
            className="h-9 w-9 shrink-0 rounded-md bg-white object-contain p-1"
          />
          <div>
            <div className="text-[15px] font-bold tracking-[0.2px]">
              PT. Infrastruktur Bisnis Sejahtera
            </div>
            <div className="text-xs text-slate-200">
              Digital Signature Verification
            </div>
          </div>
        </header>

        <section className="p-5.5">
          {state.loading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-10 text-slate-500">
              <Loader2 className="h-7 w-7 animate-spin text-[#4f6272]" />
              <p className="text-sm font-medium">
                Verifying digital signature...
              </p>
            </div>
          ) : state.isValid ? (
            <>
              <div className="mb-5 flex items-center gap-3 rounded-[10px] border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-emerald-900">
                <div className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                  <Check className="h-5 w-5 stroke-[2.5]" />
                </div>
                <div className="text-[15px] font-bold">Signature Verified</div>
              </div>

              <div className="mb-2 border-b border-slate-200 pb-1.25 text-[11.5px] font-bold uppercase tracking-[0.6px] text-slate-500">
                Signer Information
              </div>
              <div className="flex flex-col gap-2">
                <InfoRow label="Full Name" value={state.signer?.name} />
                <InfoRow label="Employee ID (NIK)" value={state.signer?.nik} />
                <InfoRow label="Position" value={state.signer?.position} />
                <InfoRow label="Division" value={state.signer?.division} />
                <InfoRow label="Department" value={state.signer?.department} />
                <InfoRow label="Email" value={state.signer?.email} />
              </div>

              <div className="mt-4.5 mb-2 border-b border-slate-200 pb-1.25 text-[11.5px] font-bold uppercase tracking-[0.6px] text-slate-500">
                Approval Details
              </div>
              <div className="flex flex-col gap-2">
                <InfoRow label="Ticket Number" value={state.document?.number} />
                <InfoRow label="Form Type" value={state.document?.form_type} />
                <InfoRow label="Signed At" value={state.document?.signed_at} />
              </div>
            </>
          ) : (
            <div className="flex items-center gap-3 rounded-[10px] border border-red-200 bg-red-50 px-4 py-3.5 text-red-900">
              <div className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-full bg-red-500 text-white">
                <X className="h-5 w-5 stroke-[2.5]" />
              </div>
              <div>
                <div className="text-[15px] font-bold">Verification Failed</div>
                <div className="text-[12.5px] opacity-90">
                  {state.errorMessage || "Invalid digital signature."}
                </div>
              </div>
            </div>
          )}
        </section>

        <footer className="border-t border-slate-200 bg-slate-50 px-5.5 py-3 text-center text-[11.5px] text-slate-500">
          Helpdesk System &bull; PT. Infrastruktur Bisnis Sejahtera
        </footer>
      </div>
    </main>
  );
}
