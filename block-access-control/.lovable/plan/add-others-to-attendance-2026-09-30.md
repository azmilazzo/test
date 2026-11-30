# Add “Others” to Attendance

## What will change
- Add **Others** as a fourth attendance status alongside Present, MC, and Leave.
- Show a remarks field only when Others is selected, and require a non-empty remark before roster submission.
- Store the remark with each attendance record so it remains available after refresh.
- Show Others totals and each staff member’s remark in Attendance History.
- Add an **Others** count and list with remarks to the Attendance Dashboard, while keeping overall staff strength accurate.

## Technical details
- Add a nullable `remarks` column to `roster_entries` through a safe database migration.
- Extend roster types, submission payloads, badges, summary counts, dashboard filters, and styling for the new status.
- Limit remarks to 500 characters, trim whitespace, and validate required remarks before writing.
- Preserve existing records; their remarks remain empty.

## Verification
- Confirm the app builds successfully.
- Test that Others cannot submit without remarks, can submit with remarks, and appears correctly in history and the dashboard.
