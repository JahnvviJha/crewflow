import { Link } from "react-router";
import { Compass } from "lucide-react";
import Button from "../components/ui/Button";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--cf-bg)] px-4 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--cf-primary-soft)] text-[var(--cf-primary-text)]">
        <Compass className="h-6 w-6" />
      </div>
      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--cf-primary-text)]">
        404
      </p>
      <h1 className="mt-1 text-xl font-semibold text-[var(--cf-text)]">
        Page not found
      </h1>
      <p className="mt-2 max-w-sm text-sm text-[var(--cf-text-muted)]">
        The page you requested does not exist or may have been moved.
      </p>
      <Link to="/" className="mt-6">
        <Button>Go to CrewFlow</Button>
      </Link>
    </div>
  );
}
