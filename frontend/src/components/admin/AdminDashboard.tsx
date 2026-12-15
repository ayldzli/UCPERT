"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { LogOut, Search, Trash2, UserPlus } from "lucide-react";
import * as api from "@/lib/api";
import { fieldErrors } from "@/lib/api";
import type { AdminAuditItem, AdminStats, AdminUser } from "@/lib/types";
import Alert from "@/components/Alert";
import Badge from "@/components/Badge";
import Button from "@/components/Button";
import Card from "@/components/Card";
import Dialog from "@/components/Dialog";
import ErrorAlert from "@/components/ErrorAlert";
import Spinner from "@/components/Spinner";
import TextField from "@/components/TextField";

const PAGE = 20;
const selectClass =
  "border-border bg-card text-ink min-h-11 rounded-xl border px-3 text-base md:text-sm";

function formatDate(iso: string, withTime = false): string {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

const sum = (values: Record<string, number>) => Object.values(values).reduce((a, b) => a + b, 0);

/** GET /admin/stats as four number tiles. */
function StatsCard({ refreshKey }: { refreshKey: number }) {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    api
      .adminStats()
      .then((s) => active && setStats(s))
      .catch((e) => active && setError(e));
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const tiles = stats
    ? [
        {
          label: "Users",
          value: stats.users.total,
          // roles with no accounts are left out of the response
          note: `${stats.users.student ?? 0} students · ${stats.users.advisor ?? 0} advisors · ${stats.users.admin ?? 0} admins`,
        },
        {
          label: "Active curricula",
          value: stats.curriculum_uploads.active ?? 0,
          note: `${stats.curriculum_uploads.failed ?? 0} failed uploads`,
        },
        {
          label: "Plans",
          value: sum(stats.plans),
          note: `${stats.plans.has_conflicts ?? 0} with conflicts`,
        },
        {
          label: "Active share links",
          value: stats.active_share_links,
          note: "plans shared with advisors",
        },
      ]
    : [];

  return (
    <Card>
      <h1 className="text-3xl">Admin</h1>
      <p className="text-muted mt-1">Accounts, usage and every admin action.</p>
      {error != null && <ErrorAlert error={error} />}
      {!stats && error == null && <Spinner />}
      {stats && (
        <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {tiles.map((t) => (
            <div key={t.label} className="bg-page rounded-2xl p-4">
              <dt className="text-muted text-sm">{t.label}</dt>
              <dd className="text-ink mt-1 text-3xl font-medium tabular-nums">{t.value}</dd>
              <dd className="text-muted mt-1 text-xs">{t.note}</dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  );
}

type Pending = { user: AdminUser; action: "delete" | "logout" } | null;

/** Search, filter and page through accounts; log a user out everywhere or delete them (asks first). */
function UsersCard({ refreshKey, onChanged }: { refreshKey: number; onChanged: () => void }) {
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [applied, setApplied] = useState({ q: "", role: "" });
  const [items, setItems] = useState<AdminUser[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .adminUsers({ ...applied, limit: PAGE, offset: 0 })
      .then((page) => {
        if (!active) return;
        setItems(page.items);
        setTotal(page.total);
        setError(null);
      })
      .catch((e) => active && setError(e));
    return () => {
      active = false;
    };
  }, [applied, refreshKey]);

  async function more() {
    try {
      const page = await api.adminUsers({ ...applied, limit: PAGE, offset: items?.length ?? 0 });
      setItems([...(items ?? []), ...page.items]);
      setTotal(page.total);
    } catch (e) {
      setError(e);
    }
  }

  async function confirm() {
    if (!pending) return;
    setBusy(true);
    setActionError(null);
    try {
      if (pending.action === "delete") {
        await api.adminDeleteUser(pending.user.id);
        setMessage(`Deleted ${pending.user.email} and all their data.`);
      } else {
        const result = await api.adminLogoutUser(pending.user.id);
        setMessage(
          `Logged out ${pending.user.email} on ${result.ended_sessions} ${result.ended_sessions === 1 ? "device" : "devices"}.`,
        );
      }
      setPending(null);
      onChanged();
    } catch (e) {
      setActionError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <section aria-labelledby="users-heading" className="flex flex-col gap-4">
        <h2 id="users-heading" className="text-xl">
          Users
        </h2>
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setApplied({ q: q.trim(), role });
          }}
          className="flex flex-wrap items-end gap-3"
        >
          <div className="min-w-0 flex-1 basis-48">
            <label htmlFor="user-search" className="mb-1.5 block text-sm">
              Search name, email or student number
            </label>
            <input
              id="user-search"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className={`${selectClass} w-full`}
            />
          </div>
          <div>
            <label htmlFor="user-role" className="mb-1.5 block text-sm">
              Role
            </label>
            <select
              id="user-role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className={selectClass}
            >
              <option value="">All</option>
              <option value="student">Students</option>
              <option value="advisor">Advisors</option>
              <option value="admin">Admins</option>
            </select>
          </div>
          <Button
            type="submit"
            variant="secondary"
            icon={<Search aria-hidden="true" className="size-4" />}
          >
            Search
          </Button>
        </form>

        {message && <Alert tone="green">{message}</Alert>}
        {error != null && <ErrorAlert error={error} />}
        {items === null && error == null && <Spinner />}
        {items && (
          <>
            <p className="text-muted text-sm" role="status">
              {total} {total === 1 ? "user" : "users"}
            </p>
            {items.length > 0 && (
              <ul className="divide-border border-border divide-y rounded-2xl border">
                {items.map((u) => (
                  <li key={u.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1 basis-56">
                      <p className="text-ink font-medium">
                        {u.full_name} <Badge className="ml-1">{u.role}</Badge>
                      </p>
                      <p className="text-muted truncate text-sm">
                        {u.email}
                        {u.student_number && ` · ${u.student_number}`}
                      </p>
                      <p className="text-muted text-xs">
                        {u.plan_count} plans · {u.upload_count} uploads · since{" "}
                        {formatDate(u.created_at)}
                      </p>
                    </div>
                    {u.role !== "admin" && (
                      <div className="flex gap-2">
                        <Button
                          variant="secondary"
                          aria-label={`Log out ${u.email}`}
                          icon={<LogOut aria-hidden="true" className="size-4" />}
                          onClick={() => setPending({ user: u, action: "logout" })}
                        >
                          Log out
                        </Button>
                        <Button
                          variant="secondary"
                          aria-label={`Delete ${u.email}`}
                          icon={<Trash2 aria-hidden="true" className="size-4" />}
                          onClick={() => setPending({ user: u, action: "delete" })}
                        >
                          Delete
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {items.length < total && (
              <Button variant="secondary" className="self-start" onClick={more}>
                Show more
              </Button>
            )}
          </>
        )}
      </section>

      {pending && (
        <Dialog
          title={
            pending.action === "delete"
              ? `Delete ${pending.user.email}?`
              : `Log out ${pending.user.email}?`
          }
          onClose={() => {
            setPending(null);
            setActionError(null);
          }}
        >
          <p className="text-muted text-sm">
            {pending.action === "delete"
              ? "Deletes the account and everything it owns: curricula, completed courses, plans, share links and sessions. This cannot be undone and is recorded in the audit log."
              : "Ends all their sessions on every device. The account stays; they can log in again. Recorded in the audit log."}
          </p>
          {actionError != null && (
            <div className="mt-4">
              <ErrorAlert error={actionError} />
            </div>
          )}
          <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setPending(null)}>
              Cancel
            </Button>
            <Button
              variant={pending.action === "delete" ? "danger" : "primary"}
              disabled={busy}
              onClick={confirm}
            >
              {pending.action === "delete" ? "Delete account" : "Log out everywhere"}
            </Button>
          </div>
        </Dialog>
      )}
    </Card>
  );
}

const EMPTY_USER = {
  email: "",
  full_name: "",
  password: "",
  role: "advisor" as "student" | "advisor",
  student_number: "",
  department: "",
};

/** POST /admin/users: create an advisor (no registration code needed) or a student. */
function CreateUserCard({ onCreated }: { onCreated: () => void }) {
  const [form, setForm] = useState(EMPTY_USER);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [created, setCreated] = useState<AdminUser | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setCreated(null);
    try {
      const user = await api.adminCreateUser({
        ...form,
        email: form.email.trim(),
        full_name: form.full_name.trim(),
      });
      setCreated(user);
      setForm(EMPTY_USER);
      onCreated();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const errors = fieldErrors(error);
  const field = (name: "email" | "full_name" | "password" | "student_number" | "department") => ({
    id: `new-user-${name}`,
    value: form[name],
    error: errors[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm({ ...form, [name]: e.target.value }),
  });

  return (
    <Card>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <h2 className="text-xl">Create an account</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <TextField label="Email" type="email" autoComplete="off" {...field("email")} />
          <TextField label="Full name" {...field("full_name")} />
          <TextField
            label="Password"
            type="password"
            autoComplete="new-password"
            hint="Give it to them privately; they can change it later."
            {...field("password")}
          />
          <div>
            <label htmlFor="new-user-role" className="mb-1.5 block text-sm">
              Role
            </label>
            <select
              id="new-user-role"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value as "student" | "advisor" })}
              className={`${selectClass} w-full`}
            >
              <option value="advisor">Advisor</option>
              <option value="student">Student</option>
            </select>
          </div>
          {form.role === "student" && (
            <TextField label="Student number" optional {...field("student_number")} />
          )}
          <TextField label="Department" optional {...field("department")} />
        </div>
        {error != null && <ErrorAlert error={error} />}
        {created && (
          <Alert tone="green">
            Created {created.role} {created.email}.
          </Alert>
        )}
        <div>
          <Button
            type="submit"
            disabled={busy}
            icon={<UserPlus aria-hidden="true" className="size-4" />}
          >
            {busy ? "Creating…" : "Create account"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

const ACTION_LABEL: Record<string, string> = {
  create_user: "Created user",
  delete_user: "Deleted user",
  logout_user: "Logged out user",
};

/** GET /admin/audit: every admin action, newest first. */
function AuditCard({ refreshKey }: { refreshKey: number }) {
  const [items, setItems] = useState<AdminAuditItem[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    api
      .adminAudit({ limit: PAGE, offset: 0 })
      .then((page) => {
        if (!active) return;
        setItems(page.items);
        setTotal(page.total);
      })
      .catch((e) => active && setError(e));
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const more = useCallback(async () => {
    try {
      const page = await api.adminAudit({ limit: PAGE, offset: items?.length ?? 0 });
      setItems([...(items ?? []), ...page.items]);
      setTotal(page.total);
    } catch (e) {
      setError(e);
    }
  }, [items]);

  return (
    <Card>
      <section aria-labelledby="audit-heading" className="flex flex-col gap-4">
        <h2 id="audit-heading" className="text-xl">
          Audit log
        </h2>
        {error != null && <ErrorAlert error={error} />}
        {items === null && error == null && <Spinner />}
        {items?.length === 0 && <p className="text-muted text-sm">No admin actions yet.</p>}
        {items && items.length > 0 && (
          <ol className="divide-border border-border divide-y rounded-2xl border text-sm">
            {items.map((a) => (
              <li key={a.id} className="px-4 py-3">
                <p className="text-ink">
                  <span className="font-medium">{ACTION_LABEL[a.action] ?? a.action}</span>
                  {a.target && ` ${a.target}`}
                </p>
                <p className="text-muted text-xs">
                  {formatDate(a.at, true)} · by {a.admin}
                  {a.details && ` · ${a.details}`}
                </p>
              </li>
            ))}
          </ol>
        )}
        {items && items.length < total && (
          <Button variant="secondary" className="self-start" onClick={more}>
            Show more
          </Button>
        )}
      </section>
    </Card>
  );
}

/** /admin (beyond the SRS): the admin API's screens – stats, users, create account, audit log. */
export default function AdminDashboard() {
  const [refreshKey, setRefreshKey] = useState(0);
  const changed = () => setRefreshKey((k) => k + 1);
  return (
    <>
      <StatsCard refreshKey={refreshKey} />
      <UsersCard refreshKey={refreshKey} onChanged={changed} />
      <CreateUserCard onCreated={changed} />
      <AuditCard refreshKey={refreshKey} />
    </>
  );
}
