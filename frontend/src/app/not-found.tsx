import Link from "next/link";
import { SearchX } from "lucide-react";
import Card from "@/components/Card";

/** Shown for any address that has no page (instead of Next.js's plain black-and-white 404). */
export default function NotFound() {
  return (
    <Card className="flex flex-col items-center gap-4 py-12 text-center">
      <span className="bg-primary-soft text-primary flex size-12 items-center justify-center rounded-full">
        <SearchX aria-hidden="true" className="size-6" />
      </span>
      <h1 className="text-2xl">Page not found</h1>
      <p className="text-muted max-w-sm">
        This page does not exist or is not ready yet. Check the address, or go back to the start.
      </p>
      <Link
        href="/"
        className="bg-primary text-on-primary inline-flex min-h-11 items-center rounded-xl px-5 font-medium"
      >
        Go to the start page
      </Link>
    </Card>
  );
}
