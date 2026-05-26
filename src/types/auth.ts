export interface SessionResponse {
  message: string;
  status: string;
  data: number;
  meta: {
    userId: number;
    userZuid: string;
    token?: string;
  };
  code: number;
}

export interface UserResponse {
  _meta: {
    timestamp: string;
    totalResults: number;
    start: number;
    offset: number;
    limit: number;
  };
  data: {
    ID: number;
    ZUID: string;
    authSource: string;
    authyPhoneCountryCode: string | null;
    authyPhoneNumber: string | null;
    authyUserID: string | null;
    createdAt: string;
    email: string;
    emailHash: string;
    firstName: string;
    lastLogin: string | null;
    lastName: string;
    prefs: string; // stored as a JSON string
    signupInfo: string | null;
    staff: boolean;
    unverifiedEmails: string | null;
    updatedAt: string;
    verifiedEmails: string | null;
    websiteCreator: boolean;
  };
}

export interface LoginResponse {
  message: string;
  status: string;
  data: unknown;
  meta: {
    token?: string;
  };
  code: number;
}
