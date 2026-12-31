const LABELS: Record<string, string> = {
  "insert:households": "Added a house",
  "update:households": "Updated a house",
  "delete:households": "Deleted a house",
  "insert:members": "Added a family member",
  "update:members": "Updated a family member",
  "delete:members": "Removed a family member",
  "insert:announcements": "Posted an announcement",
  "update:announcements": "Edited an announcement",
  "delete:announcements": "Deleted an announcement",
  "insert:events": "Added an event",
  "update:events": "Edited an event",
  "delete:events": "Deleted an event",
  "insert:emergency_contacts": "Added an emergency number",
  "update:emergency_contacts": "Edited an emergency number",
  "delete:emergency_contacts": "Removed an emergency number",
  "insert:complaints": "Sent a request / complaint",
  "update:complaints": "Updated a request / complaint",
  "delete:complaints": "Deleted a request / complaint",
  create_invite: "Made an invite code",
  reset_password_email: "Reset own password with an email code",
  approve_user: "Approved a registration",
  reject_user: "Rejected a registration",
  activate_user: "Turned an account on",
  deactivate_user: "Turned an account off",
  set_role_admin: "Made someone an admin",
  set_role_resident: "Removed admin rights",
  update_invite_code: "Changed the neighbourhood code",
  reset_password: "Reset a password",
  fix_recovery_email: "Fixed a recovery email",
  delete_account: "Deleted an account",
  view_household: "Viewed a house's details",
  export_data: "Downloaded all data",
};

export function auditLabel(action: string, table: string) {
  return LABELS[`${action}:${table}`] ?? LABELS[action] ?? action;
}

export type AuditRow = {
  id: number;
  action: string;
  table_name: string;
  record_id: string | null;
  created_at: string;
  actor: { full_name: string } | null;
};
