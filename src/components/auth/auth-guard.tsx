import { useNavigate, useRouterState } from '@tanstack/react-router';
import { type ReactNode, useEffect, useMemo } from 'react';

import { useVerify } from '@/hooks/api/auth/use-verify';
import { getAuthToken } from '@/lib/utils';

type AuthGuardProps = {
  children: ReactNode;
};

export default function AuthGuard({ children }: AuthGuardProps) {
  const navigate = useNavigate();
  const location = useRouterState({
    select: (state) => state.location
  });

  const isLoginRoute = location.pathname.startsWith('/login');
  const token = getAuthToken();
  const shouldVerify = Boolean(token) && !isLoginRoute;
  const verifyQuery = useVerify({ enabled: shouldVerify });
  const hasValidSession = verifyQuery.data?.code === 200;
  const isInitialLoading = verifyQuery.isLoading && !verifyQuery.data;

  const redirectTarget = useMemo(() => {
    const hash = location.hash ?? '';
    const search =
      typeof location.search === 'string'
        ? location.search
        : location.search
          ? `?${new URLSearchParams(
              Object.entries(location.search).flatMap(([key, value]) => {
                if (value === undefined || value === null) return [];
                if (Array.isArray(value)) {
                  return value.map((entry) => [key, String(entry)] as [string, string]);
                }
                return [[key, String(value)] as [string, string]];
              })
            ).toString()}`
          : '';

    return `${location.pathname}${search}${hash}`;
  }, [location.hash, location.pathname, location.search]);

  useEffect(() => {
    if (isLoginRoute) return;

    const loginUrl = `/login?redirect=${encodeURIComponent(redirectTarget)}`;

    if (!token) {
      navigate({ to: loginUrl, replace: true });
      return;
    }

    if (isInitialLoading) return;

    const isInvalid = !hasValidSession && (verifyQuery.isError || verifyQuery.data);
    if (isInvalid) {
      navigate({ to: loginUrl, replace: true });
    }
  }, [
    isLoginRoute,
    navigate,
    redirectTarget,
    token,
    hasValidSession,
    verifyQuery.isError,
    isInitialLoading
  ]);

  if (isLoginRoute) return <>{children}</>;

  if (!token || isInitialLoading) {
    return null;
  }

  if (!hasValidSession && (verifyQuery.isError || verifyQuery.data)) {
    return null;
  }

  return <>{children}</>;
}
