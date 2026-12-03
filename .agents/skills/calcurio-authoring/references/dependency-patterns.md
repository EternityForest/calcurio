# Dependency patterns

Worked examples for deciding how values should relate. The rule behind all of
them: the solver must always know which value to derive, and the user must
find it hard to enter a combination with no solution.

## Good: a fully interchangeable set

An Ohm's law calculator exposes voltage, current, and resistance. Each is
computable from the other two.

```ts
voltage:    { computable: (s) => s.current * s.resistance },
current:    { computable: (s) => s.voltage / s.resistance },
resistance: { computable: (s) => s.voltage / s.current },
```

Enter any two and the third solves. When the user later edits a third value,
the least recently edited computable is released and the values stay
consistent (or a clear conflict warning appears if the entry is
contradictory).

## Good: same quantity, several forms

A circle's radius, diameter, circumference, and area all describe one circle.
Do not write four formulas that each branch on what is filled. Declare one
equivalent group and let radius and area keep a computable for the Calculate
button:

```ts
radius: {
  equivalent: {
    diameter: (r) => r * 2,
    circumference: (r) => 2 * Math.PI * r,
    area: (r) => Math.PI * r * r,
  },
},
diameter: {
  equivalent: {
    radius: (d) => d / 2,
    circumference: (d) => Math.PI * d,
    area: (d) => Math.PI * (d / 2) ** 2,
  },
},
```

Entering any one form fills the rest; editing one clears the stale siblings,
so two forms can never disagree.

## Acceptable: one-way feed-forward

A resistor-divider designer takes input and output voltage and produces a
resistor ratio. The reverse (choosing resistors to hit a ratio) is a different
task with different constraints, so it belongs in its own calculator. A
one-way definition is correct here; do not add a second, dynamic direction.

## Questionable: overlapping editable dependents

```
A is editable and depends on B and C
C depends on A
```

A user can pin B and an A that disagrees with it, leaving C with no solution.
The form shows a conflict warning and the user has to clear a value. Prefer:

- split the conflicting inputs into separate calculators, or
- make one of the conflicting values output-only (`editable: false`), or
- express the shared quantity as an **equivalent group** so only one form can
  be the source at a time.

## Good: a fixed output with a fallback

```
C is output-only, depends on B when B is present, otherwise on A
```

This is safe because the fallback is a static choice inside one formula, not a
graph that changes shape. Still add a test for both branches.

## Bad: a dynamic dependency chain

```
B depends on A or CD based on what is filled
A depends on B or CD based on what is filled
```

Which variable feeds which changes with the state, so the solver can loop or
settle on an arbitrary answer. Model the interchangeable forms as an
equivalent group instead: exactly one known member is the source, and the
group fills the others in one pass.

## Tests for these patterns

- One test per single input: setting only that value fills every derived one.
- A test that edits two members of a group in sequence and checks the group
  stays consistent.
- A fully pinned, contradictory state test that asserts a readable error, not
  a hang or a silent wrong answer.
