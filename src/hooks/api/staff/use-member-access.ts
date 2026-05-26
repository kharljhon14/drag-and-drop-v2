import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import agent from '@/api/agent';
import { useCurrentInstance } from '@/hooks/api/accounts/use-current-instance';
import { useGetUser } from '@/hooks/api/auth/use-get-user';
import { getWebengineUrl } from '@/lib/webengine';
import type { StaffMember } from '@/types/staff';

const normalizeList = (values?: Array<string | null>) =>
  (values ?? []).map((value) => String(value ?? '').trim()).filter((value) => value.length > 0);

const EMPTY_ACCESS = {
  isMember: false,
  allowAll: false,
  isNational: false,
  allowedDivisions: new Set<string>(),
  allowedTerritories: new Set<string>(),
  allowedLocations: new Set<string>()
};

export function useMemberAccess() {
  const { currentInstance } = useCurrentInstance();
  const userQuery = useGetUser();
  const email = userQuery.data?.data.email?.trim().toLowerCase();
  const staffUrl = useMemo(() => {
    if (!currentInstance?.randomHash) return '';

    const url = new URL(getWebengineUrl(currentInstance.randomHash, '/-/gql/staffs.json'));
    url.searchParams.set('zpw', 'tsasecret123');

    return url.toString();
  }, [currentInstance?.randomHash]);

  const staffQuery = useQuery({
    enabled: Boolean(email) && userQuery.isSuccess && Boolean(staffUrl),
    queryKey: ['staff-members', staffUrl],
    queryFn: () => agent.generic.get<StaffMember[]>(staffUrl),
    staleTime: 1000 * 60 * 10,
    gcTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
    refetchOnMount: false
  });

  const access = useMemo(() => {
    if (!email || !staffQuery.data || staffQuery.data.length === 0) {
      return EMPTY_ACCESS;
    }

    const member = staffQuery.data.find(
      (entry) =>
        String(entry.email ?? '')
          .trim()
          .toLowerCase() === email
    );

    if (!member) return EMPTY_ACCESS;

    const divisions = normalizeList(member.member_divisions);
    const territories = normalizeList(member.member_territories);
    const locations = normalizeList(member.member_locations);
    const isNational = String(member.national_member ?? '') === '1';

    return {
      isMember: true,
      allowAll: false,
      isNational,
      allowedDivisions: new Set(divisions),
      allowedTerritories: new Set(territories),
      allowedLocations: new Set(locations)
    };
  }, [email, staffQuery.data]);

  return {
    ...staffQuery,
    email,
    ...access
  };
}
