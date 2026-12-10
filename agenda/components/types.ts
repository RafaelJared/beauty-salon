export type Appointment = {
  id: string; booking_code: string | null; status: string; source: string;
  starts_at: string | null; ends_at: string | null; duration_minutes: number | null; buffer_minutes: number;
  service: string; service_id: string | null; price_snapshot: string | null;
  professional_id: string | null; professional_name: string | null; professional_color: string | null;
  customer_id: string | null; customer_name: string; phone: string; notes: string | null; cancel_reason: string | null;
  created_at: string; legacy_date: string | null; legacy_time: string | null;
};
export type Conflict = { type: "appointment" | "block"; same_professional: boolean; label: string; service: string | null;
  status: string | null; professional: string | null; starts_at: string; ends_at: string };
export type Professional = { id: string; name: string; color: string; active: boolean };
export type Service = {
  id: string; slug: string | null; name: string; description: string | null; price: string | null; price_amount: number | null;
  duration_text: string | null; duration_min_minutes: number | null; duration_max_minutes: number | null;
  duration_default_minutes: number | null; buffer_minutes: number; popular: boolean; active: boolean; sort_order: number; professionals: number;
};
export type Block = { id: string; professional_id: string | null; professional_name: string | null; kind: string; starts_at: string; ends_at: string; reason: string | null };
export type Me = { username: string; display_name: string; email: string | null; role: "admin" | "professional"; professional_id: string | null; mfa: boolean };
