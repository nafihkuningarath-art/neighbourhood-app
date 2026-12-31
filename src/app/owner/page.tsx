import Link from "next/link";
import {
  Ban, Download, FileLock2, KeyRound, Lock, LockOpen, Power, ShieldAlert, ShieldCheck, ShieldPlus, Ticket, UserMinus, Users,
} from "lucide-react";
import { ownerGate } from "@/lib/owner";
import { createAdminClient } from "@/lib/supabase/admin";
import { auditLabel } from "@/lib/audit";
import { nowMs, showDateTime, showMobile } from "@/lib/format";
import type { Profile } from "@/lib/types";
import {
  lockAccount, lockConsole, makeAdmin, removeAdmin, revokeAllInvites, setMaintenance, unlockExport, unlockAccount,
} from "@/app/actions/owner";
import { ActionButton } from "@/components/ActionButton";
import { LogoMark } from "@/components/Brand";
import { PasswordInput } from "@/components/PasswordInput";
import { ChangePasscodeForm, ExportPasswordForm, SetupForm, SharedCodeForm, UnlockForm } from "@/components/owner/OwnerForms";
import { getSharedCode } from "@/lib/shared-code";

const WATCH = ["export_data", "set_role_admin", "set_role_resident", "delete_account", "reset_password", "fix_recovery_email",
  "deactivate_user", "activate_user", "approve_user", "reject_user", "create_invite"];
const DANGER = new Set(["export_data", "set_role_admin", "set_role_resident", "delete_account", "reset_password"]);

const OWNER_LABELS: Record<string, string> = {
  console_opened: "Opened the console", passcode_set: "Set the passcode", passcode_changed: "Changed the passcode",
  wrong_passcode: "⚠️ Wrong passcode typed", export_password_set: "Set the export password",
  export_turned_off: "Turned off downloads", export_plain_on: "Turned the Excel password off (plain file)", export_plain_off: "Turned the Excel password back on", export_unlocked: "Unlocked Excel downloads", app_closed: "Closed the app", app_opened: "Opened the app",
  invites_cancelled: "Cancelled unused invite codes", account_locked: "Locked an account",
  account_unlocked: "Unlocked an account", shared_code_on: "Turned on the shared code", shared_code_off: "Turned off the shared code", admin_removed: "Removed admin rights", admin_added: "Made someone an admin", backup_downloaded: "Downloaded full backup",
};

function Gate({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <div className="mx-auto max-w-sm pt-10">
      <div className="mb-6 flex items-center gap-3">
        <LogoMark size={44} className="size-11 animate-pop" />
        <div>
          <h1 className="text-xl font-bold">{title}</h1>
          <p className="text-sm text-slate-500">Owner access</p>
        </div>
      </div>
      <section className="card">{children}</section>
    </div>
  );
}

export default async function OwnerConsole({ searchParams }: PageProps<"/owner">) {
  const { user, state, unlocked } = await ownerGate();

  if (!state.has_passcode) return <Gate title="Set up owner access"><SetupForm /></Gate>;
  if (!unlocked)
    return (
      <Gate title="Owner console">
        {state.locked
          ? <p className="text-sm text-heart-600">Too many wrong tries. Try again in 15 minutes.</p>
          : <UnlockForm />}
      </Gate>
    );

  const q = String((await searchParams).q ?? "").replace(/\D/g, "");
  const admin = createAdminClient();
  const since = new Date(nowMs() - 30 * 86_400_000).toISOString();
  const [{ data: people }, { data: events }, { data: ownerLogs }, invites, authUsers, shared] = await Promise.all([
    admin.from("profiles").select("*").order("created_at", { ascending: false }).limit(3000).returns<Profile[]>(),
    admin.from("audit_logs").select("action, actor_id, record_id, created_at").in("action", WATCH)
      .gte("created_at", since).order("created_at", { ascending: false }).limit(300),
    admin.rpc("sys_owner_logs", { p_limit: 40 }),
    admin.from("invites").select("id", { count: "exact", head: true })
      .is("used_at", null).is("revoked_at", null).gt("expires_at", new Date(nowMs()).toISOString()),
    admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    getSharedCode(),
  ]);
  const all = people ?? [];
  const name = new Map(all.map((p) => [p.id, p.full_name]));
  const auth = new Map((authUsers.data?.users ?? []).map((u) => [u.id, u]));
  const admins = all.filter((p) => p.role === "admin" && p.id !== user.id);
  const count = (a: string) => (events ?? []).filter((e) => e.action === a).length;
  const wrongPasscodes = ((ownerLogs ?? []) as { action: string; created_at: string }[])
    .filter((l) => l.action === "wrong_passcode" && l.created_at >= since).length;
  const found = q.length >= 5 ? all.filter((p) => p.mobile.includes(q) && p.id !== user.id).slice(0, 10) : [];
  const banned = (id: string) => {
    const until = auth.get(id)?.banned_until;
    return !!until && new Date(until).getTime() > nowMs();
  };

  const adminSlotsFree = admins.length < 2;
  const AccountRow = ({ p }: { p: Profile }) => {
    const last = auth.get(p.id)?.last_sign_in_at;
    const isLocked = banned(p.id) || !p.is_active;
    return (
      <li className="flex flex-wrap items-center gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium">
            {p.full_name}
            {isLocked && <span className="badge ml-2 bg-red-100 text-red-800">Locked</span>}
          </p>
          <p className="text-xs text-slate-500">
            {showMobile(p.mobile)} · {p.role} · last login {last ? showDateTime(last) : "never"}
          </p>
        </div>
        <div className="flex gap-2">
          {isLocked
            ? <ActionButton action={unlockAccount} fields={{ user_id: p.id }} label="Unlock" icon={<LockOpen className="size-4" />} />
            : <ActionButton action={lockAccount} fields={{ user_id: p.id }} label="Lock" icon={<Ban className="size-4" />}
                className="btn-secondary btn-sm text-heart-600" />}
          {p.role === "admin"
            ? <ActionButton action={removeAdmin} fields={{ user_id: p.id }} label="Remove admin" icon={<UserMinus className="size-4" />} />
            : p.status === "approved" && p.is_active && !isLocked && adminSlotsFree &&
              <ActionButton action={makeAdmin} fields={{ user_id: p.id }} label="Make admin" icon={<ShieldPlus className="size-4" />} />}
        </div>
      </li>
    );
  };

  const stats = [
    { label: "Approved accounts", value: all.filter((p) => p.status === "approved").length },
    { label: "Waiting approval", value: all.filter((p) => p.status === "pending").length },
    { label: "Admins", value: all.filter((p) => p.role === "admin").length },
    { label: "Invite codes waiting", value: invites.count ?? 0 },
  ];
  const monthly = [
    { label: "Excel downloads", value: count("export_data"), warn: count("export_data") > 0 },
    { label: "Admin changes", value: count("set_role_admin") + count("set_role_resident"), warn: count("set_role_admin") > 0 },
    { label: "Accounts deleted", value: count("delete_account"), warn: count("delete_account") > 0 },
    { label: "Passwords reset", value: count("reset_password") },
    { label: "New approvals", value: count("approve_user") },
    { label: "Wrong owner passcodes", value: wrongPasscodes, warn: wrongPasscodes > 0 },
  ];

  return (
    <>
      <header className="mb-6 flex items-center gap-3">
        <LogoMark size={44} className="size-11" />
        <div className="flex-1">
          <h1 className="text-2xl font-bold tracking-tight">Owner console</h1>
          <p className="text-sm text-slate-500">Only you can see this page. Admins don&apos;t know it exists.</p>
        </div>
        <form action={lockConsole}><button className="btn-secondary btn-sm"><Lock className="size-4" /> Lock</button></form>
      </header>

      <div className="stagger mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="card p-4"><p className="text-2xl font-bold">{s.value}</p><p className="text-xs text-slate-600">{s.label}</p></div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={`card ${state.maintenance ? "border-heart-600 bg-red-50" : ""}`}>
          <h2 className="flex items-center gap-2 font-semibold"><Power className="size-5 text-brand-700" /> App status</h2>
          <p className="mt-1 mb-3 text-sm text-slate-600">
            {state.maintenance
              ? "CLOSED. Only you can use the app. Nobody else can log in, see data or register."
              : "Open. Use Emergency close if something looks wrong: it blocks everyone except you at once."}
          </p>
          <ActionButton action={setMaintenance} fields={{ on: state.maintenance ? "false" : "true" }}
            label={state.maintenance ? "Open the app again" : "Emergency close"}
            className={state.maintenance ? "btn-primary w-full" : "btn-danger w-full"}
            icon={<ShieldAlert className="size-5" />} />
        </section>

        <section className="card">
          <h2 className="flex items-center gap-2 font-semibold"><FileLock2 className="size-5 text-brand-700" /> Excel downloads</h2>
          <p className="mt-1 mb-3 text-sm text-slate-600">
            {state.export_plain
              ? "Password OFF. Admins can download a plain Excel file with no password. It opens in Google Sheets and Excel. You get an alert on every download."
              : state.export_password_set
                ? "Password ON. Admins need the export password, and the file opens only in Microsoft Excel (Google Sheets cannot open locked files). You get an alert on every download."
                : "Downloads OFF. Set a password, or turn the password off to allow plain downloads."}
          </p>
          <ExportPasswordForm isSet={state.export_password_set} isPlain={state.export_plain} />
          <p className="mt-4 mb-2 text-sm text-slate-600">
            Wrong password 5 times locks an admin for 5 minutes, 5 more times for 10 minutes, and after 5 more only you can open it again here.
          </p>
          <ActionButton action={unlockExport} fields={{}} label="Unlock Excel downloads (all admins)" className="btn-secondary w-full" />
        </section>
      </div>

      <section className={`card mt-4 ${shared ? "border-accent-200 bg-accent-50" : ""}`}>
        <h2 className="flex items-center gap-2 font-semibold"><Users className="size-5 text-brand-700" /> Shared registration code</h2>
        {shared ? (
          <>
            <p className="mt-1 text-sm text-slate-600">
              <b>On.</b> Anyone with this code can register (they still need admin approval). Admins see it on their Invite page.
            </p>
            <p className="my-3 rounded-2xl bg-surface py-3 text-center font-mono text-2xl font-bold tracking-[0.2em] text-brand-800 ring-1 ring-brand-200">{shared.code}</p>
            <p className="mb-3 text-sm text-slate-600">
              {shared.until ? <>Works until <b>{showDateTime(shared.until)}</b></> : <>Stays the same <b>until you turn it off</b></>} · <b>{shared.uses}</b> {shared.uses === 1 ? "family" : "families"} registered with it.
              If it reaches the wrong people, make a new code or turn it off.
            </p>
          </>
        ) : (
          <p className="mt-1 mb-3 text-sm text-slate-600">
            Off. Only personal one-time codes work. Turn this on for the first big sign-up: one code for all families,
            which the admins share in the WhatsApp group. Every new account still needs admin approval.
          </p>
        )}
        <SharedCodeForm active={!!shared} />
      </section>

      <section className="card mt-4">
        <h2 className="flex items-center gap-2 font-semibold"><ShieldCheck className="size-5 text-brand-700" /> Monthly security check (last 30 days)</h2>
        <div className="stagger mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {monthly.map((m) => (
            <div key={m.label} className={`rounded-2xl p-3 ${m.warn ? "bg-accent-50 ring-1 ring-accent-200" : "bg-slate-50"}`}>
              <p className="text-xl font-bold">{m.value}</p><p className="text-xs text-slate-600">{m.label}</p>
            </div>
          ))}
        </div>
        <ul className="mt-4 divide-y divide-slate-100 text-sm">
          {(events ?? []).filter((e) => DANGER.has(e.action)).slice(0, 25).map((e, i) => (
            <li key={i} className="flex justify-between gap-3 py-2">
              <span><b>{name.get(e.actor_id ?? "") ?? "Someone"}</b> · {auditLabel(e.action, "profiles")}
                {e.record_id && name.get(e.record_id) ? ` — ${name.get(e.record_id)}` : ""}</span>
              <span className="shrink-0 text-xs text-slate-500">{showDateTime(e.created_at)}</span>
            </li>
          ))}
          {!(events ?? []).some((e) => DANGER.has(e.action)) && <li className="py-2 text-slate-500">No risky actions this month. 👍</li>}
        </ul>
      </section>

      <section className="mt-4">
        <h2 className="mb-1 flex items-center gap-2 font-semibold"><Users className="size-5 text-brand-700" /> Admins ({admins.length} of 2)</h2>
        <p className="mb-3 text-sm text-slate-600">Only you can add or remove admins. To add one, search their mobile number below and tap <b>Make admin</b>.</p>
        {admins.length ? <ul className="list-card">{admins.map((p) => <AccountRow key={p.id} p={p} />)}</ul>
          : <p className="card text-sm text-slate-500">No other admins.</p>}
      </section>

      <section className="card mt-4">
        <h2 className="flex items-center gap-2 font-semibold"><Ban className="size-5 text-brand-700" /> Find an account</h2>
        <p className="mt-1 text-sm text-slate-600">Search by mobile number to <b>make admin</b>, or to <b>lock</b> someone (logs them out and blocks login until you unlock).</p>
        <form className="mt-3 flex gap-2">
          <input name="q" defaultValue={q} inputMode="numeric" placeholder="e.g. 98765" className="input" aria-label="Mobile number" />
          <button className="btn-secondary shrink-0">Search</button>
        </form>
        {q.length >= 5 && (found.length
          ? <ul className="mt-3 divide-y divide-slate-100 rounded-2xl ring-1 ring-slate-200">{found.map((p) => <AccountRow key={p.id} p={p} />)}</ul>
          : <p className="mt-3 text-sm text-slate-500">No account with that number.</p>)}
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="card">
          <h2 className="flex items-center gap-2 font-semibold"><Download className="size-5 text-brand-700" /> Full backup</h2>
          <p className="mt-1 mb-3 text-sm text-slate-600">
            Everything in one locked Excel file: houses, members, accounts, requests, invites and the activity log.
            It opens only with your owner passcode.
          </p>
          <form method="post" action="/owner/backup" className="space-y-3">
            <PasswordInput name="passcode" placeholder="Owner passcode" autoComplete="off" required aria-label="Owner passcode" />
            <button className="btn-primary w-full"><Download className="size-5" /> Download full backup</button>
          </form>
        </section>
        <section className="card">
          <h2 className="flex items-center gap-2 font-semibold"><Ticket className="size-5 text-brand-700" /> Invite codes</h2>
          <p className="mt-1 mb-3 text-sm text-slate-600">{invites.count ?? 0} unused codes are waiting. If you think codes leaked, cancel them all.</p>
          <ActionButton action={revokeAllInvites} fields={{}} label="Cancel all unused codes" className="btn-secondary w-full" />
          <h2 className="mt-6 flex items-center gap-2 font-semibold"><KeyRound className="size-5 text-brand-700" /> Owner passcode</h2>
          <div className="mt-3"><ChangePasscodeForm /></div>
        </section>
      </div>

      <section className="card mt-4">
        <h2 className="font-semibold">Your private log</h2>
        <p className="text-xs text-slate-500">Only you can see this. None of it appears in the admins&apos; activity log.</p>
        <ul className="mt-3 divide-y divide-slate-100 text-sm">
          {((ownerLogs ?? []) as { action: string; detail: string | null; created_at: string }[]).map((l, i) => (
            <li key={i} className="flex justify-between gap-3 py-2">
              <span>{OWNER_LABELS[l.action] ?? l.action}{l.detail ? ` — ${l.detail}` : ""}</span>
              <span className="shrink-0 text-xs text-slate-500">{showDateTime(l.created_at)}</span>
            </li>
          ))}
        </ul>
      </section>
      <p className="mt-6 text-center text-xs text-slate-500">
        The console locks itself after 30 minutes. <Link href="/home" className="font-semibold text-brand-700">Back to the app</Link>
      </p>
    </>
  );
}
