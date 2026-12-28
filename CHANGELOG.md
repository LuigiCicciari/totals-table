# Changelog

All notable changes to Totals Table. Versions follow [Semantic Versioning](https://semver.org): MAJOR.MINOR.PATCH, where a patch fixes bugs, a minor version adds features without breaking anything, and a major version changes something existing (read its notes before updating). The version in use shows when hovering the info icon in the table's toolbar.

## 1.14.0 (2026-12-28)

**Added**
- Undo: a button in the toolbar, and Ctrl+Z, steps back through up to 20 changes to the layout, such as moving, hiding, resizing or sorting columns, adding subtotals, switching saved layouts or Reset. For authors, and for viewers who can change the layout. Changes made in Format aren't included, and saving there starts Undo over. Filters a change removed, such as by hiding a filtered column, come back with it.

**Changed**
- A column's Trend settings in Format hold both choices: under the number, or in a column of its own.
- Which subtotal levels start collapsed is set in Format → Totals and layout → Subtotals instead of the column menu.
- Hide formatting in a column's menu is now Hide colors.
- Format says in words why a column totals the way it does, instead of giving a rule number, and Trends no longer shows as On before a number is picked.
- The default Freeze choice is called Automatic, with a note on what it freezes.

**Fixed**
- Choosing a saved layout that also switches a column's parameter kept the column but dropped the filter saved on it, so the table showed every row.
- A long layout name no longer spills out of a narrow toolbar or pushes its buttons off the edge.

## 1.13.0 (2026-12-28)

**Changed**
- The Format window is organized by what you're setting, in five sections: Columns, Totals and layout, Charts and details, Viewers and Table appearance. Every setting is still there, and saved settings carry over unchanged.
- Columns shows one column at a time with everything about it in one place: header, total, number format, color, lines, trend and more. The list says how each column is set up, and links jump to a part of its settings.
- Trends list each number with whether it gets a line under it, a column of its own, and which direction is good.
- Settings you don't use stay folded, and each heading says what is on. Two date ranges has an example.
- Format opens on Columns the first time, then on the section you used last.
- The filter row and its value lists are one choice: Off, Type to filter, or Type, or pick from a list of values.
- A column's menu groups its actions under Sort, Arrange, Calculate and Column options, and the Layouts button says Layouts.

**Added**
- Apply saves and updates the table while Format stays open. Cancel then drops only the changes made after it.

**Fixed**
- If saving fails, Format says so and keeps your changes.
- A date level set for a field that is off the sheet for now is kept.

## 1.12.1 (2026-12-23)

**Fixed**
- Hovering a trend in the row details panel showed nothing; it now lists the trend's periods, as Tab already did.
- The panel's Latest and Change headings no longer show when none of its trends have any activity.

## 1.12.0 (2026-12-23)

**Added**
- Row details (Format → Columns & totals → Row details, off by default): a › button on each row opens a panel beside the table with extra fields, the row's numbers broken down by one field, a larger pie, and its trends on a line each. The panel widens into space the table leaves empty. Also in the right-click menu, or Enter on a row. Fields picked for the panel leave the table.
- Change over a trend: an arrow and a percentage, such as ▲ 12%, beside each trend line or as a line of its own. Compare the first period or the one before with the latest, and choose for each number whether up or down is good.
- A Clear all filters chip when two or more filters are on, counting the filter row and search.

**Changed**
- Format opens on the tab you used last in this browser.
- A number that can't be combined from several rows, such as an average, is blank on those rows instead of Null.
- Format says which numbers go blank when rows combine, and offers a ratio's trend as soon as its Total is set to Ratio.

**Fixed**
- With a trend, an average, count or median total could use only the rows that still had a value. It is now blank, like the rows it can't combine.
- Saving Format while a field was off the sheet cleared its Split rows, Trends and Rows the numbers count settings. They now stay, marked "(not on the sheet)".
- A trend that starts at almost nothing, such as amounts that cancel out, showed a huge percentage in its hover. It now shows none.
- The value list button's arrow fell outside its box in Tall rows.
- In high contrast mode, selected rows and chart color keys were invisible.
- Two columns that arrive with the same name no longer mix their values.
- Import rules file can be reached with the keyboard.

## 1.11.2 (2026-12-21)

**Changed**
- A trend's hover has more room between periods and sets the change, high and low apart below a line. The latest period is labelled "Latest" instead of bold.

## 1.11.1 (2026-12-21)

**Changed**
- A trend's hover leads with the number ("Sales by Order Month"), marks every period on its larger chart, and shows the high and low on two lines.

**Fixed**
- The end dot of a trend line under a number was cut in half by the cell.

## 1.11.0 (2026-12-21)

**Added**
- Value lists in the filter row (Format → Display → "Text columns get a list of values to tick", off by default): a ▾ button next to a text column's filter box opens its values with row counts, a search box, and Select all and Clear. Ticks apply at once. The list shows the values still in rows the other filters keep, the first 1,000 A to Z, and searched buttons say what they cover ("Select the 2 shown"). Ticks and right-click Keep only / Exclude are the same filter.
- Date ranges in the filter row: date columns get From and To (both days included) and quick ranges (Last 7 days, Last 30 days, This month, Last month, counted from today in the viewer's browser; one with none of the sheet's dates shows "no data" and can't be picked) instead of a text box. A chip above the table and the Excel "Download info" tab show the range. A date at the week, month, quarter or year level shows when any of its days is in the range, with that whole period's numbers. Dates from calculations match exactly unless the author sets their level under Format → Display → Date levels for date ranges; only levels the dates fit can be picked.
- Saved layouts keep the table filters and bring them back. Layouts saved before 1.11.0 leave the current filters as they are.
- Keyboard: Alt+Down opens a list or date range, Up and Down move through values, Space ticks, Esc returns to the box.

**Fixed**
- The chips above the table (Keep only, Exclude, Top N and Custom layout · Reset) were squeezed to a small square since 1.9.0, because a chart's color swatch used the same style name.
- A column-chart trend whose periods are all 0 drew an empty cell; it now shows a baseline, as a line trend shows a flat line.

## 1.10.0 (2026-12-19)

**Added**
- Trends (Format → Columns & totals → Trends): put a date on the sheet as a full date, such as Order Date at the Month level, and pick it as the Date field. Then show trends as columns of their own, one per number you tick, and as a line under number columns (pick Trend by as a Second or Third line, or add it under every sum or ratio column at once). Each trend runs in date order, as a line or as columns, and the totals row and subtotal rows show their own.
- Trend columns are named after their number's header, take the date field's place in the table, hide when their number is hidden, and can be moved and renamed from their menu.
- A trend can show a sum, such as Sales, or a ratio, such as Profit Ratio, worked out in each period from its parts. A period with no rows counts as 0 for a sum; for a ratio, a period with no value, or whose denominator adds up to zero, is a gap. Periods with no value → Show as 0 shows those as 0 instead, as ZN() does, so every trend draws one line across its periods.
- Rows the numbers count (Format → Columns & totals): a trend often needs more dates than the table reports, such as 6 weeks of trend for a 1-week selection. Keep the extra dates on the sheet, mark the reported rows with a True/False or Current field on Detail, and pick it here: number columns, totals and the split's chart count only those rows, while trends use all rows, or only those where a second field (Trend rows) is True. If the picked field leaves the sheet, the table shows no rows and says why.
- Each row is on its own scale, so its shape shows; Scale → One scale for all rows compares sizes instead. A gray line marks zero when a trend's values go both above and below it.
- Hover a trend, or move to it with the keyboard, for a larger chart with each period's value, the change over the range and the highest and lowest; screen readers hear the same. On a line, a dot marks the latest period and any period with gaps on both sides. A trend column sorts by the latest period or by the change over the range.
- Trend color (Style → Chart colors): trends can have their own color; without one they use the first chart color.
- Excel, CSV and copies get one column per period for a trend column. Trend lines under columns are left out of downloads and copies, which keep each column's own value.
- Format has a How to use Totals Table link at the top, which opens this guide.

## 1.9.1 (2026-12-16)

**Improved**
- Format: switching tabs starts the new tab at the top instead of keeping the last tab's scroll position.
- Format: settings that only work with another one on are greyed out while it's off, keeping their values: "Text filters match" needs the filter row, and weighted averages need viewers to be able to change the layout.
- Format: "Show ratio parts under ratio columns" now suggests the field your ratios most often divide by, such as Sales for Profit ÷ Sales, and its buttons match the rest of Format.
- Format: "Download current rules" and "Remove rules" are unavailable when no rules are imported.

## 1.9.0 (2026-12-15)

**Added**
- Split rows by a field (Format → Columns & totals → Split rows by): put a field such as Segment on the sheet and its rows roll up into one row each, with a chart column showing each row's mix, such as Sales by Segment. Every number column rolls up by its own totals rule, so ratios are recalculated from their parts and totals match a table without the split; an average, count, distinct count or median stays blank on every row. Format shows how many table rows the split leaves, and says why the charts are empty when no number totals as a Sum. The chart is a pie or a 100% bar, and Format warns when a split has more values than colors.
- Hover a chart, or move to it with the keyboard, for a larger breakdown with each value's share and amount; the chart column's header shows the colors. Screen readers hear the same breakdown.
- The chart column sorts rows by one value's share (the largest overall unless you pick one). Clicking a row selects all of its marks in Tableau.
- Chart colors (Format → Style): a default palette, palettes imported from your Tableau Preferences.tps file, or pasted color codes, with colors pinned to chosen values.
- Excel, CSV and copies put each value in a column of its own with its amount.

## 1.8.2 (2026-12-14)

**Added**
- Subtotal rows can sit below their rows, like a printed report: Format → Display → Totals → Subtotal rows → Below their rows. Each group's rows come first, then its subtotal row, such as "Furniture Total" (using the totals row's label), which carries the collapse arrow and row count. Nested groups close from the inside out, and a Top N "Other" row stays inside its group, above the subtotal. With Show repeated values once, a group's name shows on its first row. Collapsing or opening a group keeps its subtotal row in place on screen. Excel downloads follow the same order, with Excel's outline buttons on the subtotal rows. The grand total row keeps its own Top or Bottom setting, and existing tables keep their subtotals above until an author changes it.

**Improved**
- Format's totals "Position" setting is now labeled "Totals row", next to the new "Subtotal rows".

## 1.8.1 (2026-12-11)

**Changed**
- Totals Table no longer guesses a total it can't be sure of. Without a totals rule or a choice in Format, sums and counts add up and minimums and maximums carry over; averages, calculations such as ratios, distinct counts, medians and fields it doesn't recognize get no total. Before, they all summed, so a fresh table showed a wrong total for Profit Ratio. Authors see "Not set" in the totals row, including for a line in a stacked cell, with a tooltip, and clicking it opens Format at that column's Total; viewers see a blank cell. A rules file's "default" still applies to every column no rule matches.
  - Tables whose settings were saved before 1.8.1 keep their old totals. Format → Columns & totals offers the new behavior as a checkbox. A table that was never set up in Format has no saved settings, so it gets the new behavior.
  - In Format, a total that isn't set reads "Not set" in its list instead of "Auto", matching the totals row.
  - The Average total is now called "Average of rows (unweighted)", since it averages the rows shown, each counting once, which isn't always Tableau's own overall average.

**Improved**
- A sort or Top N on a field keeps working when the field moves under another column as a line, including in layouts viewers saved before. The column's header shows a small arrow with the line's name, such as "▼ Profit", and its tooltip and screen readers say the same. A column's menu can also sort by each line under it. A % of total or other table calculation column of that field stays too.
- Format says what a field gives up by becoming a line: subtotals grouped by it stop, and its conditional formatting doesn't show on a line.
- Line lists in Format: a ratio part that isn't on the sheet is listed as "Sales, add to the Detail shelf first". A saved line whose field has left the sheet shows as "(not on the sheet)" so it can be cleared, and comes back if the field returns. A column whose only lines are missing is no longer marked as having lines of its own.
- % of total and % of group, as a line or a column, get a Decimals setting in Format → Style → Column overrides.
- Show repeated values once: when the column is also the one subtotals group by, the row right under its subtotal row is blank too, on screen and in Excel, since the subtotal row names it. Groups of one row with no subtotal row keep the name.

**Fixed**
- On the last frozen column, the resize and freeze grips covered half of the header's menu button, so clicking its right half started a resize instead of opening the menu.

## 1.8.0 (2026-12-11)

**New**
- Stacked cells: a column can show up to two more lines in smaller text under its value, for example Profit under Profit Ratio, or Sales % of total under Sales. Set it in Format → Columns & totals → Second line (and Third line). Format says which fields now show inside the column instead of as columns of their own. In a stacked cell the column's own value is a little larger and semibold, and the lines under it are softer, so the main number stands out.
  - The list suggests the column's own % of total and % of group (for columns that add up, not ratios or averages), and the two parts of its ratio total, before the other fields.
  - Show ratio parts under ratio columns sets up a whole sheet at once: name the field your ratios share (Sales, in Profit Ratio = Profit ÷ Sales) and each ratio column gets its other part underneath. Lines already chosen are kept: the part goes in the next free line, and a column with two lines already is skipped and named.
  - Each line totals and subtotals by its own rule, including Top N "Other" rows, so a ratio line totals from its parts and a % of group line shows each subtotal's share of the level above.
  - The header shows the column's own name; tick Name every line in the header to list the others. The header tooltip and screen readers always name every line.
  - A long first line, such as a long name, wraps onto the space the other lines leave.
  - The column sorts, filters and colors by its own value. The fields under it are hidden as columns of their own but stay on the sheet, and search finds their values. Hiding the column brings its lines back as columns of their own. Conditional formatting applies to the column's own value, not to the lines under it.
  - Copies, Excel and CSV put each line in a column of its own, right after the column. Excel gives each its own number format and totals; CSV stays raw data.
- Format → Columns & totals hides Header from parameter and Hide when in workbooks without parameters, where they had nothing to offer, and says so.
- Row height: Tall (64 pixels) and Custom (40 to 200 pixels). Adding a stacked line raises the row height to Tall when needed, and Format → Style says how many lines fit. Rows too short for every line show as many as fit, starting with the column's own value, and leave the rest for screen readers.

Nothing changes for a table until an author sets up a stacked cell or picks a new row height.

## 1.7.15 (2026-12-09)

**Fixed**
- Format: parameter lists (Header from parameter, Hide when and threshold parameters) are sorted A to Z, ignoring case and with numbers in order ("Column 2" before "Column 10"). They used to follow Tableau's order, which had no clear pattern.

**Also new in the repository**
- TERMS.md sums up the terms of use in plain words, and the README screenshot uses real Sample - Superstore figures.

## 1.7.14 (2026-12-07)

**Changed**
- The manifest now asks for Extensions API 1.12, the version that shipped with Tableau 2024.2 and added viz extensions and the tooltips this table uses. It used to say 1.11 (Tableau 2024.1), which had viz extensions only as a preview. Nothing changes on Tableau 2024.2 or later.
- Browser tab titles read "Totals Table" and "Totals Table: Format".
- README: explains why viz extensions can't total ratios the way Tableau's own tables do, what a ratio column needs, and that workbooks get each new version from the hosted copy. The .trex link downloads the file.

## 1.7.13 (2026-12-04)

**Fixed**
- A ratio total's multiplier in Format must be a positive number. A value like "-5" or "1e999" used to flip the total's sign or leave it blank; it now counts as 1, and the box shows 1 when you leave it. Settings saved in a workbook are checked the same way when it opens.
- Format: picking "Ratio" as a total before choosing its two fields showed "undefined ÷ undefined" and asked for "undefined" on the Detail shelf. It now reads "Ratio", or "Profit ÷ …" with one field chosen, and says "Choose both fields for this ratio".

## 1.7.12 (2026-12-04)

**Fixed**
- Currency shown without thousands separators, such as "$1234.56" or "1234,56 €", keeps that style in totals, subtotals and Excel downloads instead of gaining separators ("$98765.40", not "$98,765.40"). Columns whose values are all under 1,000 still group their totals, since their values can't show a separator either way.
- The 1.7.11 notes said Excel downloads keep a workbook's decimal and thousands separators. Excel always shows the separators of the computer that opens the file, so a file made from "1.234,56 €" opens as "1,234.56 €" on a US computer. The numbers, decimals, currency position and spacing are kept. The 1.7.11 entry is corrected.

## 1.7.11 (2026-12-04)

**Added**
- Number formats from outside the US are kept. A workbook showing "1.234,56 €", "1 234,56 €", "12,5 %" or "CHF 1'234.50" gets totals and subtotals in the same style: the same decimal and thousands separators, the currency before or after the number, and the same spacing. Excel downloads keep the currency position and spacing; Excel itself shows the separators of the computer that opens the file. When a value like "1.234" could be read either way, the underlying number decides. A column whose values never show a separator (small whole numbers) follows the other columns, and count, % of total, rank and difference columns follow the column they come from. US formats are unchanged.
- A new icon: a flamingo standing on the totals row.
- PRIVACY.md describes what the extension does with data: it stays in the browser, nothing is sent anywhere, and there are no analytics or cookies.

## 1.7.10 (2026-12-04)

**Fixed**
- Excel downloads of large tables no longer freeze the page. The file is built in chunks and the toolbar shows "Preparing Excel… 45%" as it goes. On 40,000 rows and 15 columns, the longest pause went from about 4 seconds to under 2 (the last step, compressing the file, can't be split). A second click while a download is being prepared is ignored.
- The pages no longer use an inline script, so a server with a strict Content Security Policy (script-src 'self') shows no error.
- Two invisible characters in the code that cleans Excel text are now written as escape codes, so an editor or tool can't silently change them.

## 1.7.9 (2026-12-03)

From a review of 1.7.7 and 1.7.8.

**Fixed**
- Flag duplicates: the count now comes before the value ("×2 CA-2016-152156"), so a narrow column can't cut it off and numbers stay lined up. Fit to contents leaves room for it.
- Flag duplicates: link cells keep the count and the screen reader text, and Excel matches link cells on their value, as on screen, not on a fixed link label. The same applies to colors by value.
- Flag duplicates is no longer offered for date columns, which Excel couldn't flag.
- Excel builds the duplicate count into the number format the same way as threshold symbols, and shows large counts with separators, as on screen.
- Leave out one-row subtotals: a group whose only row sits under Top N's "Other" keeps its subtotal row, so no "Other" row appears without its group.
- Leave out one-row subtotals: with "Show repeated values once", a row from a left-out group starts a new run, as it would under a subtotal row, on screen and in Excel.
- The totals label is cleaned of characters Excel can't store.

**Wording**
- Format: the duplicates note says which rows are counted, and the Formatting help mentions Flag duplicates.
- README: lists the features tested in Tableau Cloud through 1.7.7.

## 1.7.8 (2026-12-03)

**Added**
- Flag duplicates (opt-in, Format → Formatting → Style): a value that appears more than once in the rows shown gets a light purple tint and its count, for example "CA-2016-152156 ×2". Screen readers hear "Appears 2 times". Works on text and number columns; text matches ignoring capitals, blanks are never flagged, and the count follows filters and search. Excel shows the same tint and count. A column that flags duplicates always shows its values, even with "Show repeated values once" ticked.

## 1.7.7 (2026-12-01)

**Added**
- Totals label (Format → Display → Label): the totals row can say something other than "Total", for example "All regions". Excel uses the same label.
- Leave out one-row subtotals (opt-in, Format → Display): a group with only one row gets no subtotal row, since it would only repeat that row. The row stays in its place, on screen and in Excel.

**Changed**
- Format: the Columns & totals and Formatting tabs open with one short line, and the details sit under "How these settings work" and "About colors and symbols".
- Format: the Style boxes on the Formatting tab are all the same width.
- README: says the totals row can sit at the top or bottom.

## 1.7.6 (2026-11-30)

From a full review of 1.7.5. Nothing new to turn on.

**Fixed**
- Show repeated values once: the first row on screen now always shows its values. Before, the row counted as "first" was the one hidden behind the header, so the top row could be blank.
- Show repeated values once: a value only hides when every text column to its left also repeats, ticked or not, so a State no longer hides across a Region change. A cell with a different link address is never hidden, and Excel compares link addresses too.
- Hidden repeated cells no longer keep their colors-by-value background, and keyboard focus on one shows its value.
- A cell range selected by dragging or Shift+arrows is cleared when Search or a filter box changes the rows, so copy and Keep only never act on other rows.
- Count totals: a count in the first column shows as "Total · 793" instead of being replaced by "Total"; a table whose only totals are counts now shows its totals row; Excel leaves out an empty totals row on tables without totals, and keeps the "Total" label in the first cell's number format when there's no plain text column.
- The Top N "Other" label no longer covers a count total.
- A difference between two count columns totals as a whole number.
- The column menu shows the total for text columns that count.
- The sort announcement and the Download info tab no longer name a sort or subtotal on a hidden column, and never read "(none)".
- Ratio rules: when two parameter-driven columns both show a part's name (for example "Sales"), the total is left blank with a note instead of silently using the first. A field's exact name now comes before a plural match, and a header showing the exact name comes before a plural field.
- The Format dialog sees what each parameter-driven header shows, so its "resolves to" text matches the table.
- A rules file can use median, count or countd as its default.
- The totals row keeps a whole-row tint behind cells that have text colors or data bars.
- Excel no longer applies a leftover threshold to a text column.
- A viewer who renames or resizes a column saves only that change, so later author renames still reach them.
- A shared layout that follows the author's update also takes the author's saved column settings, so it isn't marked "(edited)".
- Search highlighting is skipped for the rare text whose lowercase form changes length, instead of highlighting the wrong letters.
- Screen readers hear "Off target" (not "Below target") for a bad value, which is right when lower is better.
- Tinted rows show a hover highlight, and selected tinted rows keep the frozen-column line and range highlight.
- Excel downloads no longer fail when a sheet name cut to 31 characters ends in an apostrophe, and a "$" in a sheet name no longer garbles the file name.
- CSV keeps text longer than 32,767 characters.
- Saved settings are checked more strictly: settings sections take only known keys of the right type, link and group values must be text, and colors by value only accept the listed colors.
- Number formatting is about 15 times faster. On 40,000 rows with subtotals, a "% of group" column refreshed in 221 ms instead of 1,225 ms in testing, and other computed columns gain too.
- Dragging a selection redraws only when the range changes.
- The page no longer logs an error when opened outside Tableau.

**Wording**
- Format: the viewer layout setting lists everything it controls (subtotals, Top N, calculation columns, hiding formatting, saved layouts), the weighted-average setting says it needs it, the "(none)" setting explains what viewers see when it's off, the Columns help covers Description, repeated values, Hide when and Hidden, and the rules list reads naturally ("1 rule", "Average", "1 decimal").
- README: viewer options that need "Let viewers change the layout" say so, examples use Superstore values, and accessibility, CSV dates and layout files are described accurately.

## 1.7.5 (2026-11-30)

**Added** (opt-in; nothing changes until an author turns these on)
- Whole-row colors: thresholds and colors by value have a new "whole row" choice under "Color the". The row is tinted, the cell that set it keeps its ✓ ! ✕ symbol and screen reader word, and the leftmost column wins when several color the same row. For thresholds, "Apply to" works as for cell colors (colors by value color rows only), selected rows stay visibly selected, and Excel fills the same rows.
- Show repeated values once: a checkbox per text column in Format → Columns & totals. A value hides when it matches the row above and every ticked column to its left also matches; group rows start a new block, and the first row on screen always shows its values. Screen readers, copy, Keep only and Exclude still use every value. Excel matches the screen with the repeats blank and leaves its filter buttons off, as it does for subtotals. CSV keeps every value.

In testing on 40,000 rows with both on, a full redraw took 127 ms instead of 124 ms, and a scroll step 5.8 ms instead of 4.5 ms.

## 1.7.4 (2026-11-30)

**Added** (opt-in; nothing changes until an author picks these)
- Median, Count and Distinct count totals. Pick them per column in Format → Columns & totals, or in a rules file (`median`, `count`, `countd`). They work on totals, subtotals and Other rows, and in Excel.
- Text columns can total as Count or Distinct count, for example the number of different customers. Counts always show as whole numbers, even in a currency column. "Total" moves to the first text column that isn't showing a count.
- Thresholds can color totals and subtotals only: Format → Formatting → "Apply to" now offers rows only, rows plus totals and subtotals, or totals and subtotals only.
- README section on hosting your own copy, for organizations that don't allow extensions from outside their network.

Distinct count and median look at every row of each group, so on 40,000 rows with subtotals a full redraw took about 113 ms instead of 76 ms in testing. Plain totals are unchanged.

## 1.7.3 (2026-11-30)

**Added** (all opt-in; nothing changes until an author turns them on)
- Column descriptions: Format → Columns & totals has a Description box under each header name. The note shows in the header tooltip and is read by screen readers.
- Colors by value for text columns: Format → Formatting lists text columns with a "Colors by value" style. Pick values and a color for each (red, amber, green, blue, purple or gray), and choose whether to color the background or the text. Matching ignores capitals and uses the whole value shown. Excel downloads keep the colors, and viewers can hide them from the column menu like other formatting.
- "Download info" tab in Excel: Format → Download → Add a "Download info" tab to Excel files. Each Excel file then lists the sheet, download time, layout, rows shown, table filters, search, Keep only and Exclude, top or bottom N, sort and subtotals, by column header. Dashboard filters set in Tableau are not listed, since they are already applied to the data.

## 1.7.2 (2026-11-23)

**Added**
- Columns whose header follows a parameter now follow the totals rules for the field they show. If "Column 1" shows Profit Ratio, it totals as Profit ÷ Sales; switch it to Discount and it averages. Rules match the header first, then the field name. Totals set for the column in Format still win.
- Rules can carry an optional number format, for example `"format": { "kind": "percent", "dec": 1 }`, so a parameter-driven column is formatted for the field it shows. Settings made in Format for that column win. Format → Totals rules lists each rule's format.
- A weighted-average total is marked with a small "wtd" in the header, and screen readers hear "weighted average total".
- Authors see a warning when a table's settings pass 1 MB, and a failed save says so too. Tableau doesn't publish a size limit for extension settings, and typical tables use a few KB, so this is a safety net.

**Changed**
- A ratio part named in a rule can now be a parameter-driven column whose header shows that name, so a ratio total that was blank because the part wasn't on the Detail shelf may now show a value. Set the column's total in Format to choose the parts.
- Columns already totaling as a weighted average now show the small "wtd" mark in the header.
- A rule written for a field's name now also applies to a parameter-driven column showing that name. Workbooks that relied on such a column summing will total by the rule instead. Set the column's total in Format to keep a sum.

## 1.7.1 (2026-11-20)

From a full review of 1.7.0.

**Fixed**
- Saving or renaming a layout from the keyboard put focus on the first button ("Published layout") instead of the name box, so pressing Space or Enter reset the layout. Focus now goes to the name box.
- Number filters and color thresholds use the units the column shows: on a column shown in thousands ("$0.52K"), 0.5 means $500. Thresholds read from a parameter still use the parameter's real value.
- Table filters belong to what a column shows. Hiding a filtered column, or switching its field with a parameter, now clears that column's filters instead of filtering by a column you can't see or by values from the old field.
- A viewer on a shared layout they haven't changed now gets the author's updated version, instead of keeping the old one and showing "(edited)". A viewer who changed it keeps their version.
- Renaming a parameter-driven column keeps the new name only while the column shows the same field. Renames saved before this version apply as before.
- Esc in a box (filter, search, rename) only leaves the box; it no longer clears the dashboard selection.
- Clicking a header gives the table keyboard focus, as clicking a cell does.
- Enter on a plain cell no longer selects the row (Space does). Enter still sorts headers, opens and closes subtotal rows and opens links.
- The current cell stays on its column when columns are moved.
- A blank subtotal group sorts last, like blank rows, instead of by its "Null" text.
- Added columns (rank, % of total and so on) are no longer matched by totals rules, so renaming one to a field's name can't blank another column's total.
- Date columns are described as oldest to newest, not A to Z, in header tooltips and announcements.
- Screen readers: the table's rows keep distinct positions when filters leave no rows, menus list their items as menu items, toolbar buttons say they open a menu or panel, only the first sort column carries the sort state, and "Loading..." counts aren't read out repeatedly.
- A ratio total whose part is hidden by its parameter describes that part as "a hidden column" instead of the parameter's "(none)" value.
- If Tableau is slow to send parameters on first load, the table asks once more, so parameter-driven columns don't show their field names.
- Settings saved in a workbook are checked when it opens: a totals rule, number format, "(none)" list or formatting entry that isn't valid is dropped, and the rest of the table still loads. A "__proto__" key in saved settings is ignored.
- Rules files: a multiplier must be a positive number, and "when" values, numerators and denominators must be text. Before, a bad multiplier silently became 1.
- Copying a cell that starts with a quote followed by =, +, - or @ also gets a leading apostrophe.

**Known differences, not changed**
- Excel data bars run from 0 to the column's largest value; on screen, negative values get red bars scaled by the largest absolute value. Bars on totals rows show on screen only.
- Excel can show "-0.00" for a tiny negative number that the table shows as "0.00".

## 1.7.0 (2026-11-19)

**Added**
- Keyboard support for the table. It is one Tab stop (plus the filter boxes when the filter row is on): arrow keys, Home, End, Ctrl+Home, Ctrl+End, Page Up and Page Down move between cells, including the group header, header, filter and totals rows. Enter sorts a header (Shift+Enter adds a sort), Alt+Down Arrow opens a column or group menu, Space selects a row (Ctrl+Space adds to the selection), Enter opens and closes subtotal and Other rows and opens links, Shift with the arrow keys highlights cells, Ctrl+C copies them (or the current cell when nothing is highlighted or selected), and Shift+F10 or the Menu key opens the cell menu.
- Menus move with the arrow keys, and closing one returns focus to where it was opened.
- Screen readers: the table is a grid with column headers, row and column positions for every row (even when only part of a large table is drawn), sort direction, selected rows and open or closed groups. Sorting and opening or closing groups are announced, as row counts and copies already were. Header menu buttons and links are no longer separate Tab stops.

**Changed**
- Clicking, dragging, menus and the look of the table are unchanged, and the focus outline appears only while the keyboard is in use. After clicking in the table, the arrow keys and Page Up/Down move the current cell (scrolling with it) instead of only scrolling, and Space selects the row, which sends the selection to the dashboard like a click. Drawing while scrolling takes about 0.5 ms longer on a 40,000-row test table (3.0 ms instead of 2.5 ms); full redraws are unchanged.

**Fixed**
- Copying no longer leaves keyboard focus nowhere.

## 1.6.6 (2026-11-19)

**Fixed**
- Ratio rules matched by name no longer guess. When a rule's name fits more than one number column (for example SUM(Sales) and AVG(Sales), which both show as Sales), the total uses the one SUM among them, since a ratio of totals needs summed values, and authors see a note saying which. If there is no single SUM, the total stays blank and authors see why until the fields are chosen in Format. Before, the first column found was used. Ratios picked in Format and rules that name the full field are unchanged.
- Dates written as text are checked strictly: times such as 12:61 or 24:00 stay as text instead of rolling over to the next hour or day, and years below 100 keep their value instead of being read as 19xx.
- Ratio rules that name the full field (for example "Orders" when a column's field is exactly Orders) pick that column whatever the column order, and the author note lists both sides when both were chosen this way. A ratio picked in Format must use number columns; a saved choice pointing at a text column leaves the total blank with a reason.
- Headers from parameters: a dotted prefix only counts when at least two parameters share it, so a single parameter such as "Target.Sales" no longer takes over a "Sales" column. Once a prefixed parameter is chosen for any column, Auto only uses that prefix, including for a column that has just one prefixed match.
- CSV downloads keep whole numbers exact. Numbers with more than 15 digits were trimmed (1234567890123456 came out as 1234567890123460).

Note: Excel can't show dates before 1900, so such dates show as ##### in an Excel download. The CSV keeps them.

## 1.6.5 (2026-11-18)

**Fixed**
- Headers from parameters: Auto now also finds parameters with a dotted prefix, so a field "Column 1" follows a parameter "east.Column 1" when no parameter is named exactly "Column 1". This is common when a set of column parameters is copied for another dashboard. When several prefixed sets fit (east.Column 1 and west.Column 1), Auto follows the prefix chosen for any other column under Header from parameter, so picking one column's parameter sets the rest; with no such choice it links nothing rather than guess. This also brings back hiding a column when its parameter is set to "(none)" for these columns. Before, they showed "Auto (none found)" and didn't follow or hide.
- Format's Columns & totals help explains that Auto matches by name and can't see calculation formulas.

## 1.6.4 (2026-11-17)

**Fixed**
- The freeze line looked doubled in the header and filter rows, because the grab handle drew its own line next to the column's edge line. The grab area is still 8px wide but is now invisible, so the freeze line is one line from top to bottom. Hovering the grab area turns the header's edge the accent color.

## 1.6.3 (2026-11-17)

**Changed**
- CSV downloads keep numbers at full value instead of rounding them to the decimals the table shows. A CSV is for pivots and further math, and rounded values made recalculated ratios drift from the dashboard (for example a Profit Ratio rebuilt from Profit and Sales rounded to whole dollars). The CSV and Excel downloads now hold the same values; Excel still shows them formatted. Values are trimmed to 15 significant digits so floating-point noise like 0.30000000000000004 comes out as 0.3.

## 1.6.2 (2026-11-17)

**Fixed**
- Ratio totals set in Format now use exactly the columns picked. Before, when two number columns shared a name (for example SUM(Sales) and AVG(Sales), which both show as Sales), the total could quietly use the other one. Choices already saved in workbooks keep working and now resolve correctly.
- Ratio rules only match number columns, so a text column with the same name is never used as a numerator or denominator. When a rule's name matches more than one number column, the first is still used and authors see a note in the total's tooltip and in Format saying so. Viewers don't see the note.
- In Format, the numerator and denominator lists show the full field (SUM(Sales), AVG(Sales)) when number columns share a name, so they can be told apart.
- CSV downloads and copied cells: text that starts with spaces or tabs before =, +, - or @ also gets a leading apostrophe. Number columns are unchanged.

## 1.6.1 (2026-11-17)

**Fixed**
- Double-clicking a column edge now shrinks a column that is wider than it needs to be, and repeated double-clicks no longer widen it. Link columns fit their link text instead of the web address behind it.
- Search matches what cells show: a link labeled "View" is no longer found by its hidden address, and matches inside link text are highlighted.
- A weighted average whose weight column is hidden goes back to the normal total, instead of naming the hidden column.
- Copying cells: text that starts like a spreadsheet formula (=, +, - or @) gets a leading apostrophe, so pasting into Excel can't run it. Number columns are copied as before.
- Table settings saved in the workbook are checked when the table loads: colors must be real hex colors, and layout values must be well-formed.
- A blank-total explanation in a header tooltip uses a colon instead of a dash.

## 1.6.0 (2026-11-17)

**Added**
- Double-click the right edge of a column header to fit the column to its contents (header, totals, subtotals and the rows shown, up to 600px wide).
- Search highlights the matching text in each cell, and the row count says how many rows match.
- % of group: a column that sums can get a companion "% of group" column from its menu while the table has subtotals. Each row shows its share of the group it sits in, and each subtotal row shows its share of the level above. Without subtotals it shows the share of the total, and its tooltip says so.
- Weighted averages, opt-in: with "Let viewers total a column as a weighted average" turned on in Format → Display, anyone who can change the layout can pick "Total as weighted average…" in a number column's menu and choose the weight column, for example Discount weighted by Sales. Totals and subtotals use Σ(value × weight) ÷ Σ(weight), the column menu and tooltip say which weight is used, and the choice is saved with that person's layout. Rows missing either value are left out, and weights that add up to zero or less leave the total blank. "Use the normal total" goes back.

**Fixed**
- The column resize grip is easier to grab: all of it is now inside the header, and the menu arrow no longer sits under it.

## 1.5.0 (2026-11-16)

**Added**
- Shared layouts: while editing, authors can save named layouts in the workbook from the Layouts button. Every viewer finds them in the Layouts menu under Shared, above their own layouts, and can switch to them or save their own copy. Authors can update, rename, delete, export and import them; viewers can't change them.
- Collapsed groups are remembered. What a viewer leaves collapsed stays that way on their next visit, without counting as a layout change. Saved and shared layouts keep their collapsed groups, and a level collapsed as a whole also collapses groups that appear in new data. "Update" is always offered for the layout in use, so its current view can be saved at any time.
- Authors can tick "Viewers start with this level collapsed" in a subtotal column's menu to set the starting view for everyone. Collapsing while editing no longer changes what viewers see by accident.

## 1.4.2 (2026-11-16)

**Fixed**
- Saved layouts only ever set the parameters that decide what columns show today, even if a layout file lists others, so a layout can never change a date range.
- Parameters added or renamed after the table was placed are picked up without reopening the workbook (in Format and for Hide when and layouts).
- Dragging the freeze line while the table is scrolled sideways moves it where you point instead of jumping several columns. The freeze line and the resize grip beside it are easier to grab.
- "Reset name" for viewers only appears for their own renames and brings back the author's name.
- Layout actions (Update, Rename, Delete, choosing a layout) work correctly even if the data refreshes while the Layouts menu is open. Choosing a layout no longer briefly shows "(edited)", and sorting then clearing the sort no longer counts as an edit.
- "Save current layout as" with an existing name asks before replacing it.
- Selections and highlighted cells clear when the data refreshes or the table is re-sorted, instead of landing on different rows.
- Data loads run one at a time, so quick successive refreshes can't collide.
- Excel data bars respect a viewer's Hide formatting and scale from zero like the bars on screen.
- Copying a subtotal or Other row copies what it shows. CSV header names are protected against spreadsheet formulas.
- Tableau tooltips close when the pointer moves onto subtotal or Other rows. A resize can no longer trigger a sort by accident. Right-click allows paste in text boxes.
- "Keep them last even when sorted" checks the same leading text columns as the default order.

## 1.4.1 (2026-11-16)

**Fixed**
- A saved layout that doesn't have its column settings yet (such as one saved before 1.4.0) now shows as edited, so "Update" appears in the Layouts menu and saves them in one click.

## 1.4.0 (2026-11-16)

**Added**
- Saved layouts remember the parameters that decide what columns show: parameters linked to a column header (for example a "Column 1" parameter set to Category or Region) and parameters used by Hide when rules. Switching to a layout sets them again, along with its column arrangement, so a "Category View" and a "Region View" can each bring back their own columns. Date ranges and other parameters are never saved or changed. Changing one of those parameters by hand marks the layout as edited, and Update saves the new choice. A saved value that is no longer available is skipped with a short note. Export and import include these values. Layouts saved before this version pick them up the next time they're updated.

## 1.3.5 (2026-11-16)

**Changed**
- The freeze line shows a hand cursor (closing while you drag it), so it reads as something to move rather than a column edge to stretch.

## 1.3.4 (2026-11-16)

**Fixed**
- The last frozen column can be resized again. Its resize grip sat under the freeze line's handle; the freeze line now keeps the edge and the resize grip sits just inside it.

## 1.3.3 (2026-11-16)

**Changed**
- Clearing a selection works the way it does in Tableau and spreadsheets: click the selected row again, click any empty space in the table (below the rows, right of the last column, or the bar above the table), or press Esc. Each clears the selected rows, their selection on the rest of the dashboard, and the highlighted cells. Copying also clears the cell highlight, since it has done its job.

## 1.3.2 (2026-11-16)

**Fixed**
- Viewers no longer see build details anywhere: thresholds that come from a parameter show its current value instead of its name; total descriptions use the column headers on screen; notes about blank totals and which rule applied are shown only while editing; the Compare list leaves out columns hidden by a parameter, and a difference column hides when either of its columns is hidden.
- Top or Bottom N: viewers who can't change the layout can still turn it off with its chip; Excel keeps the Other rows even when subtotal rows are left out of the file; running totals follow the rows as shown; Keep only and Exclude no longer offer a value from inside an Other row; Copy whole table keeps grouped order.
- Excel data bars now cover data rows only, so they also work with subtotals and Other rows.
- A sort on a hidden column no longer applies unseen.
- Group names containing quotation marks work in Add to group.
- In browsers that block storage, layouts saved during the session are no longer lost when Tableau refreshes the data.
- A second workbook that shares a sheet name and data source names keeps its viewer layouts when its fields change.

## 1.3.1 (2026-11-16)

**Changed**
- Turning on Top or Bottom N now always sorts the table by that column, so the rows read as a ranking even when the table was sorted by another column. A different sort can still be chosen afterwards.

## 1.3.0 (2026-11-16)

**Added**
- Hide when: extends the existing "(none)" auto-hide to any parameter and value. In Format → Columns & totals, a column can hide itself while a chosen parameter has one of the listed values, for example a True/False parameter "Show Discount" set to False, or a list parameter "View" set to "Summary". The column comes back as soon as the parameter changes, stays out of viewers' show/hide list and out of downloads while hidden, and its table calculation columns (such as % of total) hide with it. Matching ignores capitalization; several values can be separated by commas. Off until set.

## 1.2.0 (2026-11-16)

**Added**
- Top and bottom N: from a number column's menu, choose Show top or bottom (5, 10, 20, 50 or any number), for example the top 10 cities by Sales. The rest are combined into an "Other" row that totals them with the usual rules (Profit Ratio stays a true ratio) and opens with a click to show its rows. With subtotals, each group gets its own top rows and Other row. Grand totals and subtotals still include every row. Zeros and blanks never make the top. A chip above the table shows it is on and turns it off. Excel matches the screen with each Other row grouped and closed; CSV still has every row.

## 1.1.0 (2026-11-16)

**Added**
- Values shown last: in Format → Display, list catch-all values such as "Other, Unknown". In the default order they sort after everything else in their column, in any text column: a Region called "Unknown" comes last, and a city recorded as "Texas Other" comes last among the Texas cities. With subtotals, matching groups come last at their level. Values match as whole words, ignoring case ("Other" doesn't match "Mother"). Once someone sorts, they sort like every other row, unless "Keep them last even when the table is sorted" is ticked. Off until set.

## 1.0.0 (2026-11-16)

First release.

**Table**
- Fast scrolling for large tables; rows appear while the rest load
- Column drag, move, hide, resize and rename; frozen columns with a draggable freeze line
- Multi-column sorting (Shift-click or "Then sort" in a column's menu)
- Filter row, search, and right-click Keep only / Exclude, with chips to clear them and a Clear filters message when nothing matches
- Subtotals up to three levels deep, with Collapse all / Expand all per level
- Group headers over related columns, movable as a block
- Headers that follow parameters, and columns hidden when their parameter is set to "(none)"
- Links for web-address columns, or text that links to one
- Table calculation columns: % of total, rank, running total, and difference or % difference against another column
- Column stats for any column
- Right-click copy; Tableau tooltips and mark selection

**Totals**
- Totals and subtotals from rules imported into each workbook, so ratio columns total as a ratio of their summed parts; per-column overrides

**Formatting and style**
- Conditional formatting (thresholds, color scales, data bars) in colorblind-safe colors, with symbols so meaning never depends on color alone
- Table style: text size, row height, colors with contrast checks, lines, shading, totals and negative numbers
- Per-column alignment, bold and number format overrides

**Downloads**
- Excel with real numbers and formats, colors, hyperlinks, frozen panes, merged group headers and a collapsible outline for subtotals
- CSV with raw data rows only, protected against spreadsheet formulas

**Viewers**
- Layout changes saved in the viewer's own browser, plus named layouts with export and import
- Viewers never see parameter or field names; those are shown only while editing
