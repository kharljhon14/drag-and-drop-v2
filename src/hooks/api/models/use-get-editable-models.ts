import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import agent from '@/api/agent';
import { useVerify } from '@/hooks/api/auth/use-verify';
import type { GranularRole, RolePermission } from '@/types/role';

import { useGetModels } from './use-get-models';

const normalizeGranularRoles = (
  granularRoles?: Record<string, RolePermission> | GranularRole[] | null
) => {
  if (!granularRoles) return {};
  if (Array.isArray(granularRoles)) {
    return granularRoles.reduce<Record<string, RolePermission>>((acc, role) => {
      const resourceZUID = role.resourceZUID;
      if (resourceZUID) {
        acc[resourceZUID] = role;
      }
      return acc;
    }, {});
  }

  return granularRoles;
};

export function useGetEditableModels(instanceZUID?: string) {
  const modelsQuery = useGetModels(instanceZUID);
  const sessionQuery = useVerify({ enabled: !!instanceZUID });

  const usersRolesQuery = useQuery({
    enabled: !!instanceZUID && sessionQuery.isSuccess,
    queryKey: ['instance-users-roles', instanceZUID],
    queryFn: () => agent.account.getInstanceUsersRoles(instanceZUID),
    staleTime: 1000 * 60 * 10,
    gcTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false
  });

  const roleZuid = useMemo(() => {
    const userZuid = sessionQuery.data?.meta.userZuid;
    if (!userZuid) return undefined;

    const user = usersRolesQuery.data?.data.find((entry) => entry.ZUID === userZuid);
    return user?.role?.ZUID ?? user?.roleZUID;
  }, [sessionQuery.data?.meta.userZuid, usersRolesQuery.data]);

  const roleQuery = useQuery({
    enabled: !!roleZuid,
    queryKey: ['roles', roleZuid],
    queryFn: () => agent.account.getRole(roleZuid),
    staleTime: 1000 * 60 * 10,
    gcTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false
  });

  const granularsQuery = useQuery({
    enabled: !!roleZuid,
    queryKey: ['roles', roleZuid, 'granulars'],
    queryFn: () => agent.account.getRoleGranulars(roleZuid),
    staleTime: 1000 * 60 * 10,
    gcTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false
  });

  const permissions = useMemo(() => {
    if (!usersRolesQuery.isSuccess) return null;
    if (!roleZuid) {
      return { systemRole: {}, granularRoles: {} };
    }

    const role = roleQuery.data?.data;
    if (!role) return null;

    const granular =
      granularsQuery.data?.data && granularsQuery.data.data.length > 0
        ? normalizeGranularRoles(granularsQuery.data.data)
        : normalizeGranularRoles(role.granularRoles ?? null);

    return {
      systemRole: role.systemRole ?? {},
      granularRoles: granular
    };
  }, [granularsQuery.data, roleQuery.data, roleZuid, usersRolesQuery.isSuccess]);

  const permissionsByModel = useMemo(() => {
    if (!modelsQuery.data || !permissions) return undefined;

    const canReadAll = Boolean(permissions.systemRole.read);
    const canUpdateAll = Boolean(permissions.systemRole.update);

    return modelsQuery.data.data.reduce<Record<string, { canRead: boolean; canUpdate: boolean }>>(
      (acc, model) => {
        const granular = permissions.granularRoles[model.ZUID] ?? {};
        const canUpdate = canUpdateAll || Boolean(granular.update);
        const canRead = canReadAll || canUpdate || Boolean(granular.read);
        acc[model.ZUID] = { canRead, canUpdate };
        return acc;
      },
      {}
    );
  }, [modelsQuery.data, permissions]);

  const filteredData = useMemo(() => {
    if (!modelsQuery.data) return undefined;
    if (!permissions || !permissionsByModel) return undefined;

    const filtered = modelsQuery.data.data.filter(
      (model) => permissionsByModel[model.ZUID]?.canUpdate
    );

    return { ...modelsQuery.data, data: filtered };
  }, [modelsQuery.data, permissions, permissionsByModel]);

  return {
    ...modelsQuery,
    data: filteredData,
    isSuccess: modelsQuery.isSuccess && permissions !== null,
    permissionsByModel,
    roleName: roleQuery.data?.data.name,
    systemRole: permissions?.systemRole ?? roleQuery.data?.data.systemRole,
    isLoading:
      modelsQuery.isLoading ||
      sessionQuery.isLoading ||
      usersRolesQuery.isLoading ||
      roleQuery.isLoading ||
      granularsQuery.isLoading,
    isFetching:
      modelsQuery.isFetching ||
      sessionQuery.isFetching ||
      usersRolesQuery.isFetching ||
      roleQuery.isFetching ||
      granularsQuery.isFetching,
    isError:
      modelsQuery.isError ||
      usersRolesQuery.isError ||
      roleQuery.isError ||
      granularsQuery.isError
  };
}
