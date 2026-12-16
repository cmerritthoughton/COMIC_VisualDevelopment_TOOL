# ADR-002 · Ecosystem boundaries: who owns which facts

**Status:** Accepted · Dec 16, 2026 (product decision, delegated by Charles)

## Decision

1. **This system issues element IDs now** (`CHR-`, `ENV-`, `PROP-`, `VEH-`, `ANI-`, `ATM-`, `ACT-`, `GFX-`, `FX-`). IDs are permanent once issued; names can change.
2. **Story Continuity System owns story truth over time:** who a character is, relationships, what they wear or carry in issue 3, damage, age, open loops. When SCS ships its entity model, it **adopts these IDs** as an external reference column rather than this system adopting SCS's.
3. **This system owns production truth:** whether an element has an approved design, whether the artist can draw it reliably, page status, handoffs, approvals, time.
4. **Panel Foundry owns layout and lettering.** It shares only panel identity (`ISS-001-P07-04`) and the script reader (ADR-003).
5. **Underlay Forge owns procedural environments.** It hands this system exports (plan, scout views, hidden-line, tonal) keyed to an `ENV-` ID.
6. **No system blocks another.** They exchange files keyed by shared IDs. Any one can be missing and the others still work.

## Why

- **Useful now:** SCS is in Phase 0, unbuilt. Making element identity wait on it would block H1, the most valuable release. This system needs IDs in February; it issues them.
- **Resilient:** loose coupling through files and IDs means no repo's outage, rewrite or abandonment breaks the others.
- **One owner per fact** prevents two places disagreeing about whether Merrick's jacket is torn. The test for any field: *is this true in the story, or true about making the book?* Story → SCS. Making → here.
- Honors SCS's rule: Final Draft identity never becomes canonical identity. Neither does Panel Foundry's or Underlay Forge's.

## Consequences

- `elements` gets an `scs_ref` column, empty until SCS exists.
- `element_states` here holds only what production needs (which costume a page requires). When SCS ships, it becomes the source and this table is populated from SCS exports.
- SCS's planned "Production State" (its M17) should reference this system rather than rebuild it. Logged as a note for the SCS roadmap.
