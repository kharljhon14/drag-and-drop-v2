export interface StaffMember {
  email: string | null;
  member_divisions?: Array<string | null>;
  member_territories?: Array<string | null>;
  member_locations?: Array<string | null>;
  national_member?: string | number | null;
}
