import Link from "next/link";
import { Search, UserX } from "@/components/ui/pixel-icons";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function CreatorNotFound() {
  return (
    <div className="mx-auto max-w-xl py-8">
      <Card className="space-y-4 p-6 sm:p-8">
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-sm border-2 border-border bg-accent text-accent-ink shadow-control">
          <UserX className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h1 className="font-pixel text-xl uppercase tracking-wide text-ink sm:text-2xl">
            Creator Not Found
          </h1>
          <p className="text-sm text-muted">
            This creator profile does not exist or the channel link is invalid.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button asChild variant="primary">
            <Link href="/feed">Browse Feed</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/search">
              <Search className="h-4 w-4" aria-hidden="true" />
              Search All Creators
            </Link>
          </Button>
        </div>
      </Card>
    </div>
  );
}
