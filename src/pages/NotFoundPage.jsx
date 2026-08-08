import { Button } from '@/components/ui/Button.jsx';

export function NotFoundPage() {
  return (
    <div className="grid min-h-dvh place-items-center bg-surface px-6">
      <div className="text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-brand-600">404</p>
        <h1 className="mt-3 text-2xl font-semibold text-ink">This page does not exist</h1>
        <p className="mt-2 text-sm text-ink-muted">
          The link may be out of date, or the screen may belong to a part of the platform you do not have
          access to.
        </p>
        <Button to="/" className="mt-7">
          Back to home
        </Button>
      </div>
    </div>
  );
}
