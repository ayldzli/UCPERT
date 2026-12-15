import type { Course } from "@/lib/types";

/** A few courses shaped like GET /courses (see docs/walkthroughs/API_CONTRACT.md). */
export const psy101: Course = {
  id: 5,
  code: "PSY101",
  title: "Introduction to Psychology",
  credits: 3,
  is_elective: true,
  category: "social",
  prerequisites: [],
  sections: [
    {
      id: 6,
      section: "01",
      instructor: null,
      available_seats: 20,
      meetings: [
        { day: "TUE", start: "10:30", end: "11:45", location: null },
        { day: "THU", start: "10:30", end: "11:45", location: null },
      ],
      time_unavailable: false,
    },
    {
      id: 7,
      section: "02",
      instructor: null,
      available_seats: 14,
      meetings: [
        { day: "MON", start: "12:00", end: "12:50", location: null },
        { day: "WED", start: "12:00", end: "12:50", location: null },
        { day: "FRI", start: "12:00", end: "12:50", location: null },
      ],
      time_unavailable: false,
    },
  ],
};

export const cs201: Course = {
  id: 2,
  code: "CS201",
  title: "Data Structures",
  credits: 4,
  is_elective: false,
  category: null,
  prerequisites: [{ code: "CS101", min_grade: "DD" }],
  sections: [
    {
      id: 3,
      section: "01",
      instructor: "Dr. Kaya",
      available_seats: 35,
      meetings: [
        { day: "MON", start: "09:00", end: "09:50", location: null },
        { day: "WED", start: "09:00", end: "09:50", location: null },
        { day: "FRI", start: "09:00", end: "09:50", location: null },
      ],
      time_unavailable: false,
    },
    {
      id: 4,
      section: "02",
      instructor: "Dr. Demir",
      available_seats: 0,
      meetings: [{ day: "TUE", start: "15:00", end: "16:50", location: null }],
      time_unavailable: false,
    },
  ],
};

export const hist120: Course = {
  id: 9,
  code: "HIST120",
  title: "World History",
  credits: 3,
  is_elective: true,
  category: "social",
  prerequisites: [],
  sections: [
    {
      id: 13,
      section: "01",
      instructor: null,
      available_seats: null,
      meetings: [],
      time_unavailable: true,
    },
  ],
};
