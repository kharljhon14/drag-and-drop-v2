import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useEffect } from 'react';

import { useAppToast, type AppToast } from '@/hooks/use-app-toast';
import { cn } from '@/lib/utils';

import { Button } from './button';

const toastStyles: Record<AppToast['type'], string> = {
  success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  error: 'border-red-200 bg-red-50 text-red-900',
  info: 'border-blue-200 bg-blue-50 text-blue-900'
};

const toastIcon: Record<AppToast['type'], typeof CheckCircle2> = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info
};

function ToastItem({ toast }: { toast: AppToast }) {
  const dismiss = useAppToast((state) => state.dismiss);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => dismiss(toast.id), toast.durationMs);
    return () => window.clearTimeout(timeoutId);
  }, [dismiss, toast.durationMs, toast.id]);

  const Icon = toastIcon[toast.type];

  return (
    <div
      className={cn(
        'pointer-events-auto w-full rounded-2xl border px-4 py-4 shadow-[0_20px_48px_rgba(0,0,0,0.2)]',
        'animate-in slide-in-from-bottom-2 fade-in-0 duration-200',
        toastStyles[toast.type]
      )}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 size-5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold leading-tight">{toast.title}</p>
          {toast.description && (
            <p className="mt-1 text-sm/5 opacity-90">{toast.description}</p>
          )}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="h-7 w-7 shrink-0 text-current/70 hover:bg-transparent hover:text-current"
          onClick={() => dismiss(toast.id)}
          aria-label="Dismiss notification"
        >
          <X className="size-4" />
        </Button>
      </div>
    </div>
  );
}

export function AppToaster() {
  const toasts = useAppToast((state) => state.toasts);
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[130] w-[min(96vw,420px)] space-y-3">
      {toasts.map((toast) => (
        <ToastItem
          key={toast.id}
          toast={toast}
        />
      ))}
    </div>
  );
}

export default AppToaster;
