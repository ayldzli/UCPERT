
"use client";

import { useState } from "react";
import Link from "next/link";

export default function UploadPage() {
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!file) {
      setMessage("Please select a file first.");
      return;
    }

    setMessage(
      `${file.name} selected successfully. Backend upload will be connected later.`,
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-12">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-8 shadow-lg">
        <div className="mb-8 text-center">
          <Link href="/" className="text-3xl font-bold text-blue-700">
            UCPERT
          </Link>
          <h1 className="mt-6 text-2xl font-bold text-slate-900">
            Upload Your Curriculum
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Upload your curriculum file to start planning your courses.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <label
            htmlFor="curriculum"
            className="flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-10 text-center transition hover:border-blue-500"
          >
            <span className="text-4xl">📄</span>
            <span className="mt-4 font-semibold text-slate-800">
              Choose a curriculum file
            </span>
            <span className="mt-2 text-sm text-slate-500">
              Supported formats: PDF and JSON
            </span>
            <input
              id="curriculum"
              type="file"
              accept=".pdf,.json,application/pdf,application/json"
              className="mt-5 block w-full text-sm text-slate-600"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setMessage("");
              }}
            />
          </label>

          {file && (
            <p className="text-sm text-slate-600">
              Selected file: <strong>{file.name}</strong>
            </p>
          )}

          <button
            type="submit"
            className="w-full rounded-lg bg-blue-700 py-3 font-semibold text-white transition hover:bg-blue-800"
          >
            Upload Curriculum
          </button>

          {message && (
            <p role="status" className="text-center text-sm text-blue-700">
              {message}
            </p>
          )}
        </form>

        <p className="mt-6 text-center text-xs text-slate-400">
          Your curriculum will be used to organize your academic plan.
        </p>
      </div>
    </main>
  );
}

