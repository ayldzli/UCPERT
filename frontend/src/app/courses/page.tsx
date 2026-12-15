
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import CourseCard from "@/app/components/CourseCard";

type Course = {
  id: number;
  code: string;
  name: string;
  department: string;
  credits: number;
  semester: string;
};

const courseData: Course[] = [
  {
    id: 1,
    code: "CSE101",
    name: "Introduction to Programming",
    department: "Computer Engineering",
    credits: 4,
    semester: "Fall",
  },
  {
    id: 2,
    code: "MATH101",
    name: "Calculus I",
    department: "Mathematics",
    credits: 4,
    semester: "Fall",
  },
  {
    id: 3,
    code: "PHY101",
    name: "Physics I",
    department: "Physics",
    credits: 3,
    semester: "Fall",
  },
  {
    id: 4,
    code: "CSE201",
    name: "Data Structures",
    department: "Computer Engineering",
    credits: 4,
    semester: "Spring",
  },
  {
    id: 5,
    code: "MATH201",
    name: "Linear Algebra",
    department: "Mathematics",
    credits: 3,
    semester: "Spring",
  },
  {
    id: 6,
    code: "CSE301",
    name: "Database Systems",
    department: "Computer Engineering",
    credits: 4,
    semester: "Spring",
  },
];

export default function CoursesPage() {
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("All");
  const [semester, setSemester] = useState("All");

  const filteredCourses = useMemo(() => {
    return courseData.filter((course) => {
      const matchesSearch =
        course.name.toLowerCase().includes(search.toLowerCase()) ||
        course.code.toLowerCase().includes(search.toLowerCase());

      const matchesDepartment =
        department === "All" || course.department === department;

      const matchesSemester =
        semester === "All" || course.semester === semester;

      return matchesSearch && matchesDepartment && matchesSemester;
    });
  }, [search, department, semester]);

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-12">
      <div className="mx-auto max-w-6xl">
        <div className="mb-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link href="/" className="text-2xl font-bold text-blue-700">
              UCPERT
            </Link>
            <h1 className="mt-4 text-3xl font-bold">Course Catalog</h1>
            <p className="mt-2 text-slate-500">
              Explore and search available courses.
            </p>
          </div>
          <Link
            href="/upload"
            className="rounded-lg bg-blue-700 px-5 py-3 font-semibold text-white hover:bg-blue-800"
          >
            Upload Curriculum
          </Link>
        </div>

        <div className="mb-8 grid gap-4 rounded-xl border bg-white p-5 md:grid-cols-3">
          <input
            type="search"
            placeholder="Search by course name or code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-blue-600"
          />

          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="rounded-lg border border-slate-300 px-4 py-3"
          >
            <option value="All">All Departments</option>
            <option value="Computer Engineering">Computer Engineering</option>
            <option value="Mathematics">Mathematics</option>
            <option value="Physics">Physics</option>
          </select>

          <select
            value={semester}
            onChange={(e) => setSemester(e.target.value)}
            className="rounded-lg border border-slate-300 px-4 py-3"
          >
            <option value="All">All Semesters</option>
            <option value="Fall">Fall</option>
            <option value="Spring">Spring</option>
          </select>
        </div>

        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold">Available Courses</h2>
          <span className="text-sm text-slate-500">
            {filteredCourses.length} courses found
          </span>
        </div>

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredCourses.map((course) => (
            <CourseCard key={course.id} course={course} />
          ))}
        </div>

        {filteredCourses.length === 0 && (
          <p className="rounded-xl bg-white p-10 text-center text-slate-500">
            No courses found. Try changing your search or filters.
          </p>
        )}
      </div>
    </main>
  );
}
