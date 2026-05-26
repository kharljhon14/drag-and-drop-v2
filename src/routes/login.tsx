import { createFileRoute, useNavigate } from '@tanstack/react-router';
import axios from 'axios';
import { ArrowRight, Loader2, Lock, Mail } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';

import agent from '@/api/agent';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { cn, getAuthToken, setAuthCookie } from '@/lib/utils';

export const Route = createFileRoute('/login')({
  component: LoginRoute
});

const AUTH_BASE_URL = 'https://auth.api.zesty.io';

type StatusType = 'idle' | 'loading' | 'success' | 'error' | 'info';

const resolveRedirectUrl = (rawRedirect: string | null) => {
  if (!rawRedirect || typeof window === 'undefined') return null;

  try {
    const redirectUrl = new URL(rawRedirect, window.location.origin);
    if (redirectUrl.origin === window.location.origin) {
      return redirectUrl;
    }
  } catch {
    return null;
  }

  return null;
};

const buildAuthUrl = (path: string, redirectUrl?: string | null) => {
  const url = new URL(path, AUTH_BASE_URL);
  if (redirectUrl) {
    url.searchParams.set('redirect', redirectUrl);
  }
  return url.toString();
};

function LoginRoute() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState<{ type: StatusType; message?: string }>({
    type: 'idle'
  });
  const [oauthProvider, setOauthProvider] = useState<'google' | 'azure' | null>(null);
  const popupRef = useRef<Window | null>(null);
  const pollRef = useRef<number | null>(null);

  const redirectParam =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('redirect')
      : null;

  const safeRedirect = resolveRedirectUrl(redirectParam);
  const fallbackRedirect =
    typeof window !== 'undefined' ? new URL('/', window.location.origin) : null;
  const redirectUrl = safeRedirect ?? fallbackRedirect;
  const redirectTarget = redirectUrl
    ? `${redirectUrl.pathname}${redirectUrl.search}${redirectUrl.hash}`
    : '/';
  const oauthRedirect = redirectUrl?.toString() ?? null;

  const googleUrl = useMemo(
    () => buildAuthUrl('/google/login', oauthRedirect),
    [oauthRedirect]
  );
  const microsoftUrl = useMemo(
    () => buildAuthUrl('/azure/login', oauthRedirect),
    [oauthRedirect]
  );

  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;

    let isActive = true;

    setStatus({ type: 'loading', message: 'Checking your session...' });

    agent.auth
      .verify()
      .then((response) => {
        if (!isActive) return;

        if (response.code === 200) {
          setStatus({ type: 'success', message: 'Session active. Redirecting...' });
          navigate({ to: redirectTarget });
          return;
        }

        setStatus({
          type: 'error',
          message: 'Your session expired. Please sign in again.'
        });
      })
      .catch(() => {
        if (!isActive) return;
        setStatus({
          type: 'error',
          message: 'Your session expired. Please sign in again.'
        });
      });

    return () => {
      isActive = false;
    };
  }, [navigate, redirectTarget]);

  useEffect(() => {
    return () => {
      if (pollRef.current) {
        window.clearInterval(pollRef.current);
      }
      popupRef.current?.close();
    };
  }, []);

  const startOauthFlow = (provider: 'google' | 'azure') => {
    if (oauthProvider) return;

    const url = provider === 'google' ? googleUrl : microsoftUrl;
    const width = 520;
    const height = 680;
    const left = window.screenX + (window.outerWidth - width) / 2;
    const top = window.screenY + (window.outerHeight - height) / 2;

    const popup = window.open(
      url,
      'zesty-auth',
      `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
    );

    if (!popup) {
      setStatus({
        type: 'error',
        message: 'Pop-up blocked. Allow pop-ups to continue with single sign-on.'
      });
      return;
    }

    popupRef.current = popup;
    setOauthProvider(provider);
    setStatus({ type: 'loading', message: 'Waiting for sign-in to finish...' });

    pollRef.current = window.setInterval(async () => {
      if (!popupRef.current || popupRef.current.closed) {
        window.clearInterval(pollRef.current ?? undefined);
        pollRef.current = null;
        popupRef.current = null;
        setOauthProvider(null);

        if (!getAuthToken()) {
          setStatus({
            type: 'error',
            message: 'Sign-in window closed. Please try again.'
          });
        }
        return;
      }

      const token = getAuthToken();
      if (!token) return;

      window.clearInterval(pollRef.current ?? undefined);
      pollRef.current = null;
      popupRef.current?.close();
      popupRef.current = null;
      setOauthProvider(null);

      try {
        const response = await agent.auth.verify();
        if (response.code === 200) {
          setStatus({ type: 'success', message: 'Signed in. Redirecting...' });
          navigate({ to: redirectTarget });
          return;
        }
      } catch {
        // fall through to error state below
      }

      setStatus({
        type: 'error',
        message: 'Could not verify the session. Please try again.'
      });
    }, 900);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setStatus({ type: 'loading', message: 'Signing you in...' });

    try {
      const response = await agent.auth.login(email.trim(), password);

      if (response.code === 200 && response.meta?.token) {
        setAuthCookie(response.meta.token);
        setStatus({ type: 'success', message: 'Signed in. Redirecting...' });

        navigate({ to: redirectTarget });
        return;
      }

      if (response.code === 202) {
        setStatus({
          type: 'info',
          message: 'Two-factor authentication required. Continue in your accounts login.'
        });
        return;
      }

      setStatus({
        type: 'error',
        message: response.message || 'Sign in failed.'
      });
    } catch (error) {
      const message = axios.isAxiosError(error)
        ? (error.response?.data as { message?: string } | undefined)?.message
        : error instanceof Error
          ? error.message
          : 'Sign in failed.';

      setStatus({
        type: 'error',
        message: message || 'Sign in failed.'
      });
    }
  };

  const statusStyles = {
    success: 'border-emerald-200/60 bg-emerald-50 text-emerald-900',
    error: 'border-rose-200/60 bg-rose-50 text-rose-900',
    info: 'border-amber-200/60 bg-amber-50 text-amber-900'
  } as const;
  const statusTone =
    status.type === 'success' || status.type === 'error' || status.type === 'info'
      ? statusStyles[status.type]
      : null;

  return (
    <div className="relative min-h-screen overflow-hidden px-6 py-14 sm:px-10">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-32 right-0 h-80 w-80 rounded-full bg-muted/40 blur-3xl" />
        <div className="absolute -bottom-32 left-0 h-96 w-96 rounded-full bg-muted/40 blur-3xl" />
        <div className="absolute left-1/2 top-24 h-px w-[70vw] -translate-x-1/2 bg-border/70" />
      </div>

      <div className="relative mx-auto w-full max-w-md">
        <Card className="relative border-border/70 bg-background/80 shadow-[0_24px_60px_rgba(15,23,42,0.18)] backdrop-blur-xl animate-in fade-in slide-in-from-right-8 duration-700">
          <CardHeader>
            <CardTitle className="text-2xl text-foreground">Sign in</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-3">
              <Button
                type="button"
                variant="outline"
                className="h-11 justify-start gap-3 border-border/70 bg-background/70 text-foreground hover:bg-muted/60"
                onClick={() => startOauthFlow('google')}
                disabled={status.type === 'loading'}
              >
                <GoogleIcon />
                Continue with Google
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-11 justify-start gap-3 border-border/70 bg-background/70 text-foreground hover:bg-muted/60"
                onClick={() => startOauthFlow('azure')}
                disabled={status.type === 'loading'}
              >
                <MicrosoftIcon />
                Continue with Microsoft
              </Button>
            </div>

            <div className="flex items-center gap-3 text-[0.7rem] font-semibold uppercase tracking-[0.4em] text-muted-foreground">
              <Separator className="flex-1 bg-border/70" />
              or
              <Separator className="flex-1 bg-border/70" />
            </div>

            <form
              className="space-y-4"
              onSubmit={handleSubmit}
            >
              <div className="grid gap-2">
                <Label htmlFor="login-email">
                  <Mail className="size-4 text-muted-foreground" />
                  Email
                </Label>
                <Input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="name@content.one"
                  required
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="login-password">
                  <Lock className="size-4 text-muted-foreground" />
                  Password
                </Label>
                <Input
                  id="login-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  required
                />
              </div>

              {status.message && statusTone && (
                <div
                  className={cn('rounded-lg border px-3 py-2 text-sm', statusTone)}
                >
                  {status.message}
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                className="h-11 w-full justify-between text-base"
                disabled={status.type === 'loading'}
              >
                <span>{status.type === 'loading' ? 'Signing in...' : 'Sign in with email'}</span>
                {status.type === 'loading' ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <ArrowRight className="size-4" />
                )}
              </Button>
            </form>

            {status.type === 'loading' && status.message && (
              <div className="rounded-lg border border-border/70 bg-muted/40 px-3 py-2 text-sm text-foreground">
                {status.message}
              </div>
            )}

            {redirectParam && !safeRedirect && (
              <p className="text-xs text-rose-500">
                Only same-origin redirect URLs are allowed. You will return to the editor after
                sign in.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5"
    >
      <path
        fill="#4285F4"
        d="M21.3 12.2c0-.6-.1-1.2-.2-1.8H12v3.4h5.2c-.2 1.1-.9 2.1-1.9 2.7v2.2h3.1c1.8-1.6 2.9-4 2.9-6.5z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.6 0 4.8-.9 6.4-2.4l-3.1-2.2c-.9.6-2 .9-3.3.9-2.5 0-4.6-1.7-5.3-4H3.5v2.3C5.1 19.8 8.3 22 12 22z"
      />
      <path
        fill="#FBBC05"
        d="M6.7 14.2c-.2-.6-.4-1.2-.4-1.9s.1-1.3.4-1.9V8.1H3.5C2.6 9.9 2 11.9 2 14s.6 4.1 1.5 5.9l3.2-2.3z"
      />
      <path
        fill="#EA4335"
        d="M12 6.6c1.4 0 2.7.5 3.7 1.4l2.7-2.7C16.8 3.6 14.6 2.6 12 2.6 8.3 2.6 5.1 4.8 3.5 8.1l3.2 2.3c.7-2.3 2.8-3.8 5.3-3.8z"
      />
    </svg>
  );
}

function MicrosoftIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5"
    >
      <rect
        x="3"
        y="3"
        width="8"
        height="8"
        fill="#F25022"
      />
      <rect
        x="13"
        y="3"
        width="8"
        height="8"
        fill="#7FBA00"
      />
      <rect
        x="3"
        y="13"
        width="8"
        height="8"
        fill="#00A4EF"
      />
      <rect
        x="13"
        y="13"
        width="8"
        height="8"
        fill="#FFB900"
      />
    </svg>
  );
}
