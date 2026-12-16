import Alert from "@/components/Alert";

/** Sections without published times are not conflict-free – say so (NFR-REL-01). */
export default function TimeUnavailableNote({ messages }: { messages: string[] }) {
  if (messages.length === 0) return null;
  return (
    <Alert tone="amber" title="Times not published yet">
      <ul className="list-disc space-y-1 pl-5">
        {messages.map((m) => (
          <li key={m}>{m}</li>
        ))}
      </ul>
    </Alert>
  );
}
