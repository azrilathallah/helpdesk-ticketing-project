import { Suspense } from 'react';
import Sidebar from '../components/Sidebar';
import { Outlet } from 'react-router-dom';

function ContentFallback() {
  return (
    <div className="flex min-h-[50vh] w-full items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-300 border-t-slate-600" />
    </div>
  );
}

export default function MainLayout() {
  return (
    <div className="min-h-screen w-full bg-slate-100">
      <Sidebar />
      <main className="min-h-screen min-w-0 px-4 pt-16 pb-4 sm:px-6 lg:ml-64 lg:px-6 lg:py-6">
        <Suspense fallback={<ContentFallback />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}