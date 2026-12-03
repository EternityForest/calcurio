---
name: calcurio-authoring
description: Best practices for creating and editing Calcurio calculators, calculator variables, and guidebook reference pages. Use when adding a calculator, changing variable dependencies, adding equivalents or computables, writing tests for a definition, or writing reference pages.
---

# Calcurio Authoring

Creating a calculator is a design problem before it is a coding problem: decide
which values the user may edit, how a change propagates, and how the interface
prevents contradictory input. Get the dependency graph right and the
implementation is small.

## Make inputs interchangeable

Where the math allows it, every editable value should be calculable from the
others. An Ohm's law calculator should accept any two of voltage, current, and
resistance and solve the third. A user who knows the diameter should never have
to type the radius just to satisfy the form.

Two mechanisms, chosen by what changes:

- **`equivalent`** — two or more variables describing the _same quantity_ in
  different forms. Radius, diameter, circumference, and area all describe one
  circle; any one of them fully determines the rest. Declare the map on every
  member, in both directions.
- **`computable`** — a variable derived by a formula from _different_
  quantities. Power from voltage and current; area from radius when area is
  the derived output.

A variable may declare both. Equivalents settle before computables run, so a
computable member is filled from a sibling when one exists, and its formula
keeps the value in step afterwards. A `missing(...)` result does not erase a
value the equivalent group supplied.

**One-way feed-forward is acceptable.** If the reverse direction is uncommon
or belongs in a different tool, a calculator that only goes one way is fine
and simpler than a dynamic graph. Do not contort a definition to support a
direction nobody would ask for; add a second calculator instead.

## Keep conflicts hard to create

The pinning model already helps: editing a value pins it and recomputes the
unpinned ones; **Calculate** pins the other values and solves for the target;
when everything is pinned, a computable variable other than the one just
edited is released, preferring one that can actually be solved. Design so that
every step of that process has an obvious answer.

- **Good** — a static dependency graph with no cycles. Each output depends on
  inputs or on values in the same equivalent group.
- **Good** — an output-only variable with a fixed dependency, for example
  `cost` from `quantity` and `unitPrice`. Mark it `editable: false` if the user
  must not override it.
- **Questionable** — an editable value with several independent dependents.
  If A depends on B and C while C also depends on A, a user can pin a
  combination with no consistent solution. Split the calculator, or make one
  of the conflicting values output-only.
- **Bad** — dynamic dependencies of the form "B depends on A when A is filled,
  otherwise on C". The graph changes shape under the solver. Model the
  interchangeable values as an **equivalent group** instead.

If a cycle is unavoidable, resolve it with equivalents or a single derived
output, and add a test for the contradictory fully pinned state so the user
gets a clear message rather than a frozen form.

## Framework essentials

- Declare each variable's storage `unit` (the base unit) and its
  `defaultDisplayUnit`. Values are always stored in the base unit.
- Write `computable` functions that tolerate missing inputs and return
  `missing([...])` naming exactly the variables still needed. Return finite
  numbers only; guard division by zero and negative roots.
- Equivalent maps must be symmetric: if `diameter` converts to `radius`,
  `radius` must convert back. Only group values that describe the same
  quantity — a conversion that applies in one situation but not another
  belongs in a computable, not an equivalent.
- Use `validate` for domain rules (negative lengths, zero denominators) with
  messages written for the user.
- A `computeState` definition must give every computable `() => unchanged()`.
- Simulation-backed calculators get a **Run** button; do not mix the
  incremental solver and `computeState` for the same value.

## Tests

`assertCalculatorTests` checks the full `testCases` state in base units, then
removes each computable variable and re-solves. It does **not** exercise
equivalents, so add runtime tests alongside the definition:

- entering each single form fills every other member of the group;
- editing one form after another keeps the group consistent;
- a fully pinned contradictory state reports a clear error;
- out-of-domain values are rejected by `validate`.

Keep test expectations in base units and use `toBeCloseTo` for derived values.

## Reference pages

Reference material is a guidebook, not a manual.

- **Short and narrow.** One page should answer one question or cover one task.
  The knots category keeps one knot per page. Split a growing page rather than
  padding it.
- Register the page in the category's `guidebooks` array with `id`, `title`, a
  one-line `description`, and a `source` path.
- Put the markdown and its images under
  `public/guidebooks/<category>/<page>/`, link images relatively, and give
  image filenames a version so the service worker can cache them indefinitely.
- Lead with what the page produces, then steps in order, then caveats. Keep
  safety notes close to the step they apply to.

## Before finishing

- [ ] Every editable variable is reachable; a single value solves the form.
- [ ] Interchangeable forms are an equivalent group, not duplicated formulas.
- [ ] No dynamic dependency chains; cycles, if any, resolve predictably.
- [ ] Units, `defaultDisplayUnit`, and validators are set.
- [ ] `testCases` in base units, plus runtime tests for equivalents.
- [ ] `npm test`, `npm run typecheck`, and `npm run format:check` pass.

See `references/dependency-patterns.md` for worked examples of good, bad, and
questionable graphs.
