# Planner – design notes (Frontend B Steps 4 and 8)

Source: `docs/design_idea.pdf` (393 px phone screen). Mobile-first: cards stacked in one column; on `lg` the page
becomes two columns (left: header + schedule, right: find courses + panels – Step 25).

## Components (top to bottom)

```
App header (Frontend A)  YTU logo · "Student portal" · login/avatar
/planner (page)                         src/app/planner/page.tsx
├─ PlanHeaderCard       "Build your semester" · status badge (DRAFT PLAN / HAS CONFLICTS / SHARED / REVIEWED) ·
│                       subtitle · "All changes saved" / "Saving…" · semester dropdown = plan picker (+ New plan…) ·
│                       Export plan (window.print) · advisor comment once reviewed
├─ ScheduleCard         "Weekly schedule" · semester · Week | List toggle
│  ├─ ConflictBanner    red alert: "1 course conflict · 2 overlapping meetings" + first overlap + "Conflict details"
│  ├─ DayCard × 5       "Monday" + "2 classes", or red card with "⚠ Conflict" when any block conflicts
│  │   └─ CourseBlock   code, title, time range, section/location; one colour per course; red + ⚠ if conflict
│  ├─ TimeUnavailableNote  amber note per section without published times (not conflict-free, NFR-REL-01)
│  └─ ScheduleSummary   "6 courses · 20 credits · 13.5 hrs / week" + legend "Red = overlap"
├─ FindCoursesCard      search · All subjects + Open seats filters · "N courses available" · section cards with + Add
├─ ResolveConflictCard  "⚠ Resolve a time conflict" · overlap sentence · both courses · TRY ANOTHER SECTION ·
│                       "Switch section →" (inline when the plan has conflicts; sheet/dialog after a 409 on Add)
├─ PrerequisitePanel    (Step 23 – not in the design, same card style)
└─ ElectivePanel        (Step 24 – not in the design, same card style)
```

Left out (shown in the design, not part of UCPERT): drag-and-drop "Drag a course", the Overview / Degree progress /
Registration tabs.

Course colours, in a stable order (sorted course codes): blue, purple, green, amber, then repeat.
Red is never a course colour – it only means conflict, and always comes with the ⚠ icon and the word "Conflict".

## Add / resolve flow (Step 8)

```
"+ Add" clicked → addSection(planId, sectionId)
  201 → refresh plan + conflicts; header shows "All changes saved"
  409 & isOverlapError → ResolveConflictCard as a bottom sheet (mobile) / dialog (lg):
       overlap sentence ("These courses overlap for 30 minutes on Tuesday and Thursday."),
       TRY ANOTHER SECTION list (details.alternatives), each "Switch section →" (adds that section instead),
       "Add anyway" (force=true) and "Cancel"
  409 other (duplicate / same course) → message with the server text
  404 → message; 401 → handled globally by api.ts
Existing conflicts in the plan → the same ResolveConflictCard inline below Find courses, using
GET /plans/{id}/sections/{id}/alternatives for the conflicting section added last;
"Switch section" = remove old + add new; if the add fails, the old section is added back.
```
