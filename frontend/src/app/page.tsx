export default function Home() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <nav className="flex items-center justify-between border-b bg-white px-8 py-5">
        <h1 className="text-2xl font-bold text-blue-700">UCPERT</h1>
        <div className="flex gap-6 text-sm font-medium">
          <a href="#features" className="hover:text-blue-600">
            Features
          </a>
          <a href="#about" className="hover:text-blue-600">
            About
          </a>
          <a href="/login" className="hover:text-blue-600">
            Login
          </a>
        </div>
      </nav>

      <section className="mx-auto flex max-w-6xl flex-col items-center px-6 py-28 text-center">
        <span className="mb-5 rounded-full bg-blue-100 px-4 py-2 text-sm font-semibold text-blue-700">
          University Course Planning Platform
        </span>

        <h2 className="max-w-3xl text-5xl font-bold leading-tight">
          Plan Your Academic Journey with{" "}
          <span className="text-blue-700">UCPERT</span>
        </h2>

        <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-600">
          Manage your courses, organize your academic schedule, check course
          conflicts and plan your university journey.
        </p>

        <div className="mt-9 flex flex-wrap justify-center gap-4">
          <a
            href="/register"
            className="rounded-lg bg-blue-700 px-7 py-3 font-semibold text-white hover:bg-blue-800"
          >
            Get Started
          </a>
          <a
            href="#features"
            className="rounded-lg border border-slate-300 bg-white px-7 py-3 font-semibold hover:bg-slate-100"
          >
            Explore Features
          </a>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-6xl px-6 pb-24">
        <h3 className="mb-10 text-center text-3xl font-bold">
          What You Can Do
        </h3>

        <div className="grid gap-6 md:grid-cols-3">
          <Feature
            title="Course Planning"
            description="Organize your courses and build your academic plan."
          />
          <Feature
            title="Conflict Detection"
            description="Identify overlapping courses and schedule conflicts."
          />
          <Feature
            title="Academic Tracking"
            description="Keep track of your curriculum and prerequisites."
          />
        </div>
      </section>

      <footer
        id="about"
        className="border-t bg-white py-6 text-center text-sm text-slate-500"
      >
        © 2026 UCPERT - University Course Planning Platform
      </footer>
    </main>
  );
}

function Feature({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-7 shadow-sm">
      <h4 className="mb-3 text-xl font-bold text-blue-700">{title}</h4>
      <p className="leading-7 text-slate-600">{description}</p>
    </div>
  );
}
