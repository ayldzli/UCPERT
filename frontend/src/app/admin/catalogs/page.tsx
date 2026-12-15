"use client";

import RequireAuth from "@/components/RequireAuth";
import AdminCatalogs from "@/components/AdminCatalogs";

export default function AdminCatalogsPage() {
  return (
    <RequireAuth role="admin">
      <AdminCatalogs />
    </RequireAuth>
  );
}
