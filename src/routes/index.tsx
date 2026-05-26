import { createFileRoute, useRouterState } from '@tanstack/react-router';
import { lazy, Suspense } from 'react';

import { useEnsureDefaultInstance } from '@/hooks/api/accounts/use-ensure-default-instance';

const PropertySelectScreen = lazy(() => import('@/components/property-select-screen'));
const EditorShell = lazy(() => import('@/components/editor-shell'));

function RouteFallback({ label }: { label: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
      <div className="rounded-2xl border border-border/70 bg-card px-5 py-4 text-sm text-muted-foreground shadow-sm">
        {label}
      </div>
    </div>
  );
}

export const Route = createFileRoute('/')({
  component: RouteComponent
});

export function RouteComponent() {
  useEnsureDefaultInstance();
  const pathname = useRouterState({
    select: (state) => state.location.pathname
  });

  if (pathname === '/') {
    return (
      <Suspense fallback={<RouteFallback label="Loading content list..." />}>
        <PropertySelectScreen />
      </Suspense>
    );
  }

  return (
    <Suspense fallback={<RouteFallback label="Loading editor..." />}>
      <EditorShell />
    </Suspense>
  );
}
