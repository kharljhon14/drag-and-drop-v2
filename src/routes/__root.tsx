import { createRootRoute, Outlet, useRouterState } from '@tanstack/react-router';
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools';

import AuthGuard from '@/components/auth/auth-guard';
import Header from '@/components/header';
import AppToaster from '@/components/ui/app-toaster';
import { useTheme } from '@/hooks/use-theme';
import Providers from '@/providers/providers';

export const Route = createRootRoute({
  component: RootComponent
});

function RootComponent() {
  useTheme();
  const location = useRouterState({
    select: (state) => state.location
  });
  const pathname = location.pathname;
  const hideHeader =
    pathname.startsWith('/login') || pathname === '/' || pathname.startsWith('/pvl/templates');

  return (
    <>
      <Providers>
        <AuthGuard>
          {!hideHeader && <Header />}
          <Outlet />
          <AppToaster />
        </AuthGuard>
      </Providers>
      <TanStackRouterDevtools position="bottom-right" />
    </>
  );
}
