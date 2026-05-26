export interface RolePermission {
  create?: boolean | number;
  read?: boolean | number;
  update?: boolean | number;
  delete?: boolean | number;
  publish?: boolean | number;
  grant?: boolean | number;
}

export interface GranularRole extends RolePermission {
  resourceZUID: string;
}

export interface Role {
  ZUID: string;
  name: string;
  systemRole?: RolePermission;
  granularRoles?: GranularRole[] | Record<string, GranularRole>;
}

export interface RoleResponse {
  data: Role;
}

export interface RoleGranularsResponse {
  data: GranularRole[];
}

export interface InstanceUserRole {
  ZUID: string;
  email?: string;
  granularRoleZUID?: string | null;
  granularRoles?: Array<{ resourceZUID?: string; name?: string }> | null;
  role?: {
    ZUID: string;
    name?: string;
  };
  roleZUID?: string;
  roleName?: string;
}

export interface InstanceUsersRolesResponse {
  data: InstanceUserRole[];
}
