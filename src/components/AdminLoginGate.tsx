"use client";

import AdminLogin from "@/components/AdminLogin";

/** PIN screen for the standalone admin pages (refreshes on success). */
export default function AdminLoginGate() {
  return (
    <main className="min-h-screen flex items-center justify-center px-5" style={{ background: "#f5f0eb" }}>
      <AdminLogin onClose={() => window.history.back()} onSuccess={() => window.location.reload()} />
    </main>
  );
}
