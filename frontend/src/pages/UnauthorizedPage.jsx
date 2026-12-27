import { Link } from "react-router";
import { ShieldX } from "lucide-react";
import Button from "../components/ui/Button";

export default function UnauthorizedPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--cf-danger-soft)] text-[var(--cf-danger)]">
        <ShieldX className="h-6 w-6" />
      </div>
      <h1 className="text-xl font-semibold text-[var(--cf-text)]">
        Access restricted
      </h1>
      <p className="mt-2 max-w-md text-sm text-[var(--cf-text-muted)]">
        Your account does not have permission to view this page. Contact an
        administrator if you believe this is a mistake.
      </p>
      <Link to="/" className="mt-6">
        <Button variant="secondary">Return to Overview</Button>
      </Link>
    </div>
  );
}
