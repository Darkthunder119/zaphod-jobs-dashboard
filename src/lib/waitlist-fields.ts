export const WAITLIST_FIELDS = [
  { value: "engineering", label: "Engineering (Software & Infrastructure)" },
  { value: "data_ai", label: "Data, Analytics & AI" },
  { value: "product", label: "Product Management" },
  { value: "design", label: "Design (UX/UI/Research)" },
  { value: "marketing", label: "Marketing & Growth" },
  { value: "sales", label: "Sales & Business Development" },
  { value: "finance", label: "Finance & Accounting" },
  { value: "people", label: "People & Recruitment" },
  { value: "operations", label: "Operations & Program Management" },
  { value: "customer_success", label: "Customer Success & Support" },
  { value: "legal", label: "Legal & Compliance" },
  { value: "other", label: "Other" },
] as const;

export function waitlistFieldLabel(value: string): string {
  return WAITLIST_FIELDS.find((field) => field.value === value)?.label ?? value;
}

export const WAITLIST_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "joined",
] as const;

export type WaitlistStatus = (typeof WAITLIST_STATUSES)[number];

export const WAITLIST_STATUS_LABELS: Record<WaitlistStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  joined: "Joined",
};
