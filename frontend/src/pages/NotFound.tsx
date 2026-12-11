import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] p-4">
        <Compass className="h-8 w-8 text-emerald-400" />
      </div>
      <h1 className="mt-4 font-display text-2xl font-semibold">Sector not found</h1>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        This area of the map has not been surveyed. Return to the Command Center to continue.
      </p>
      <Link to="/" className="mt-5">
        <Button>Back to Command Center</Button>
      </Link>
    </div>
  );
}