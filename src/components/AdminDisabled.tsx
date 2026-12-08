export default function AdminDisabled() {
  return (
    <main className="min-h-screen flex items-center justify-center px-6" style={{ background: "#f5f0eb" }}>
      <div className="bg-white rounded-3xl shadow-sm px-6 py-8 max-w-sm text-center">
        <div className="text-3xl mb-3">🔒</div>
        <h1 className="font-bold text-gray-900">Admin is turned off</h1>
        <p className="text-gray-500 text-sm mt-3 leading-relaxed">
          Set <code className="bg-gray-100 px-1 rounded">ADMIN_ENABLED=true</code> and{" "}
          <code className="bg-gray-100 px-1 rounded">DATABASE_URL</code> in Vercel, then redeploy.
        </p>
      </div>
    </main>
  );
}
