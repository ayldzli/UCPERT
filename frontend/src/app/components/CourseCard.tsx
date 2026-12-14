
type Course = {
  id: number;
  code: string;
  name: string;
  department: string;
  credits: number;
  semester: string;
};

type CourseCardProps = {
  course: Course;
};

export default function CourseCard({ course }: CourseCardProps) {
  return (
    <article className="rounded-xl border bg-white p-6 shadow-sm transition hover:shadow-md">
      <div className="mb-4 flex items-center justify-between">
        <span className="rounded-md bg-blue-100 px-3 py-1 text-sm font-semibold text-blue-700">
          {course.code}
        </span>

        <span className="text-sm text-slate-500">
          {course.credits} Credits
        </span>
      </div>

      <h3 className="text-lg font-bold">{course.name}</h3>

      <p className="mt-2 text-sm text-slate-500">
        {course.department}
      </p>

      <div className="mt-5 border-t pt-4 text-sm text-slate-600">
        Semester: <strong>{course.semester}</strong>
      </div>
    </article>
  );
}
