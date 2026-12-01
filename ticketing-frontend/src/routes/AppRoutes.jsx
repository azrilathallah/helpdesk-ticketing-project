import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import ProtectedRoute from "../components/ProtectedRoute";

const MainLayout = lazy(() => import("../layouts/MainLayout"));

const LoginPage = lazy(() => import("../pages/auth/LoginPage"));
const DashboardPage = lazy(() => import("../pages/dashboard/DashboardPage"));
const CreateTicketPage = lazy(() => import("../pages/ticket/CreateTicketPage"));

const CustomerFormPage = lazy(() => import("../pages/ticket/sap/CustomerFormPage"));
const VendorFormPage = lazy(() => import("../pages/ticket/sap/VendorFormPage"));
const MaterialFormPage = lazy(() => import("../pages/ticket/sap/MaterialFormPage"));
const GLFormPage = lazy(() => import("../pages/ticket/sap/GLFormPage"));
const UserIdFormPage = lazy(() => import("../pages/ticket/sap/UserIdFormPage"));
const CostProfitFormPage = lazy(() => import("../pages/ticket/sap/CostProfitFormPage"));
const WbsFormPage = lazy(() => import("../pages/ticket/sap/WbsFormPage"));
const ChangeRequestFormPage = lazy(() => import("../pages/ticket/sap/ChangeRequestFormPage"));

const SubmissionPage = lazy(() => import("../pages/submission/SubmissionPage"));
const ApprovalPage = lazy(() => import("../pages/approval/ApprovalPage"));
const SignatureVerificationPage = lazy(
  () => import("../pages/signature/SignatureVerificationPage")
);

function PageFallback() {
  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-slate-100">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-300 border-t-slate-600" />
    </div>
  );
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/verify-signature/:submission/:role"
          element={<SignatureVerificationPage />}
        />
        <Route
          element={
            <ProtectedRoute>
              <MainLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/dashboard" element={<DashboardPage />} />

          {/* Ticket SAP */}
          <Route path="/create-ticket" element={<CreateTicketPage />} />
          <Route
            path="/create-ticket/sap-masterdata/customer-form"
            element={<CustomerFormPage />}
          />
          <Route
            path="/create-ticket/sap-masterdata/vendor-form"
            element={<VendorFormPage />}
          />
          <Route
            path="/create-ticket/sap-masterdata/material-form"
            element={<MaterialFormPage />}
          />
          <Route
            path="/create-ticket/sap-masterdata/gl-form"
            element={<GLFormPage />}
          />
          <Route
            path="/create-ticket/sap-masterdata/userid-form"
            element={<UserIdFormPage />}
          />
          <Route
            path="/create-ticket/sap-masterdata/costprofit-form"
            element={<CostProfitFormPage />}
          />
          <Route
            path="/create-ticket/sap-masterdata/wbs-form"
            element={<WbsFormPage />}
          />

          {/* Submission */}
          <Route path="/submission" element={<SubmissionPage />} />
          <Route path="/submission/:id" element={<SubmissionPage />} />

          {/* Approval */}
          <Route path="/approval" element={<ApprovalPage />} />
          <Route path="/approval/:id" element={<ApprovalPage />} />
          <Route
            path="/approval/:id/cr-form"
            element={<ChangeRequestFormPage />}
          />
        </Route>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Suspense>
  );
}
