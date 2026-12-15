import { ArrowRight, Download, Plus, Search } from "lucide-react";
import Alert from "@/components/Alert";
import Badge from "@/components/Badge";
import Button from "@/components/Button";
import Card from "@/components/Card";
import EmptyState from "@/components/EmptyState";
import ErrorAlert from "@/components/ErrorAlert";
import PillButton from "@/components/PillButton";
import Spinner from "@/components/Spinner";
import { ApiError } from "@/lib/api";

// Throw-away page: shows every design token and shared UI piece (delete before the final release).
const swatches = [
  ["page", "bg-page"],
  ["card", "bg-card"],
  ["border", "bg-border"],
  ["ink", "bg-ink"],
  ["muted", "bg-muted"],
  ["primary", "bg-primary"],
  ["primary-soft", "bg-primary-soft"],
  ["conflict", "bg-conflict"],
  ["conflict-bg", "bg-conflict-bg"],
  ["conflict-border", "bg-conflict-border"],
  ["warning", "bg-warning"],
  ["warning-bg", "bg-warning-bg"],
  ["success", "bg-success"],
  ["success-bg", "bg-success-bg"],
  ["course-blue", "bg-course-blue"],
  ["course-blue-bg", "bg-course-blue-bg"],
  ["course-purple", "bg-course-purple"],
  ["course-purple-bg", "bg-course-purple-bg"],
  ["course-green", "bg-course-green"],
  ["course-green-bg", "bg-course-green-bg"],
  ["course-amber", "bg-course-amber"],
  ["course-amber-bg", "bg-course-amber-bg"],
] as const;

export default function DesignCheckPage() {
  const sampleError = new ApiError(400, {
    error: "Registration details are invalid.",
    details: [
      { field: "email", message: "Enter a valid email address." },
      { field: "password", message: "Password must be at least 8 characters." },
    ],
  });

  return (
    <>
      <Card>
        <h1 className="text-3xl">Design check</h1>
        <p className="text-muted mt-2">A little planning. A better week.</p>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {swatches.map(([name, cls]) => (
            <div key={name} className="text-xs">
              <div className={`border-border h-10 rounded-lg border ${cls}`} />
              <p className="mt-1">{name}</p>
            </div>
          ))}
        </div>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-xl">Buttons, pills, badge</h2>
        <div className="flex flex-wrap gap-2">
          <Button icon={<ArrowRight className="size-4" />}>Review plan</Button>
          <Button variant="secondary" icon={<Download className="size-4" />}>
            Export plan
          </Button>
          <Button variant="danger">Delete</Button>
          <Button disabled>Disabled</Button>
          <Button variant="secondary" icon={<Plus className="size-4" />}>
            Add
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PillButton>Fall 2026</PillButton>
          <PillButton>All subjects</PillButton>
          <Badge>Draft plan</Badge>
          <span className="text-muted inline-flex items-center gap-2 text-sm">
            <Search aria-hidden="true" className="size-4" /> Search name or course code
          </span>
        </div>
        <Spinner />
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl">Alerts</h2>
        <Alert tone="red" title="1 course conflict · 2 overlapping meetings">
          MATH 221 and PSY 101 overlap on Tue and Thu, 10:30–11:00 AM.
        </Alert>
        <Alert tone="amber" title="Time not published">
          HIST 120 · Section 01 has no meeting times.
        </Alert>
        <Alert tone="green" title="Curriculum validated">
          12 courses (Computer Engineering (B.Sc.))
        </Alert>
        <ErrorAlert error={sampleError} />
      </Card>

      <EmptyState
        title="No curriculum uploaded yet"
        text="Upload a JSON, PDF or Excel (.xlsx) curriculum first."
        action={{ href: "/upload", label: "Upload curriculum" }}
      />
    </>
  );
}
