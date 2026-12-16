# ADR-001 · Google Sheets is the system of record

**Status:** Accepted · Dec 16, 2026

**Decision.** The Series Binder is a Google Sheets workbook. The canonical schema lives in this repo as CSV headers and JSON Schema, so the data outlives any platform. Numbers works through CSV import and export only.

**Why.** Free, shared by link, editable by four people at once, on any computer, with Apps Script for automation. A team needs no account beyond Google and no server. At 2–4 build hours a week, a custom backend would consume the whole budget.

**Consequences.** Tools read and write schema-valid CSV/JSON or work inside the Binder through Apps Script. If Sheets ever fails the team, the CSV schema moves the data elsewhere intact.
