---
name: project-design
description: Design rules for the pages of this application, which must look like a finished product and not a prototype. Use it whenever you write or change HTML or CSS.
---

# Project design

## Structure

- Semantic HTML: a `header` with the application name in an `h1`, a `main`, a `section` with its `h2` for each block, and a `footer`.
- The `html` element carries `lang="ca"`.
- The `head` contains `meta charset`, `meta viewport`, and a descriptive `title`.

## Styles

- All styles live in `webs/styles.css`: no `style` attribute in the HTML and no styles set from JavaScript.
- Colors, spacings, and radii are defined once as CSS variables in `:root`.
- A single font family, the system one, with a base size of 16px or more.
- The content is centered, with a maximum width of 1280px.
- Each block is a card with a white background, a soft border, and rounded corners, on a light gray page background.

## Tables

- The header uses `th` with `scope="col"`.
- The name of each row is in a `th` with `scope="row"`.
- Rows are separated by a thin line, and cells have enough padding.
- Each data cell carries a `data-label` attribute with the title of its column, which is used on mobile.

## States

- States are shown as badges with the text and a soft background color: green for `Lliurat`, amber for `Tard`, and gray for `Pendent`.
- The color can never be the only clue: the text is always there.

## Density (from 700px width)

- The main table is the centerpiece of the page and must be compact.
- Each row has a single line of content and does not exceed 56px in height: inside a cell, the state and the date go side by side, never one under the other, and the date is small text.
- The actions (`Edita`, `Esborra`) are small buttons, text only, without background or border. In a student's row they go next to the name, on the same line.
- The header of a practice is narrow: the column has a maximum width of 200px (`max-width`), the title can take two lines (`white-space: normal`), and below it, in a line of small text, go the date, the days, and the actions.
- The student name column is no wider than 280px.
- This way, with three practices and the summary columns, the whole table fits without horizontal scrolling in a 1280px window.
- The first column stays fixed (`position: sticky`) when the table scrolls horizontally.

## Page order

- The table comes first, and the forms to add elements come at the end.

## Controls

- Everything that can be clicked is a `button` element with visible text, and every form field has its `label`.
- The buttons that delete are distinguished from the others.
- Each action gives a visible response: the table updates and, if it fails, a message appears.

## Accessibility

- AA text contrast.
- Visible focus on interactive elements.
- Nothing that depends only on the mouse.

## Mobile (below 700px width)

- The main table stops being a grid and becomes a card per student, with CSS only, inside a media query (`max-width: 699px`) and without changing the HTML.
- The table, the `tbody`, the rows, and the cells become `display: block`.
- Each row of the `tbody` is a card with border, radius, and margin.
- The name cell takes the full width, at the top of the card, with the full name readable (never truncated or hidden) and its actions below or beside it; here it is not sticky.
- Each data cell is a line of the card: on the left, the title of the column, taken from `data-label` with `::before` and `content: attr(data-label)`; on the right, the content of the cell.
- The label takes at least half the width of the line and is not broken in the middle of a word (no `word-break: break-all`).
- The table header is also visible: each practice `th` is a block with the title, the date, and the actions, one under the other, before the cards.
- The other header cells, the corner one and the summary columns, are hidden: on mobile only the practice ones are visible.
- The footer row is shown as one more card.
- The page never has horizontal scroll, at any width from 360px up: no element is wider than the screen.

## Responsive

- It must look good from 360px width up to desktop.

## Messages

- While the data is loading, when it cannot be loaded or saved, and when a list is empty, the page shows a clear message in Catalan.