# Totals Table (Tableau viz extension)

A fast table for Tableau worksheets, with correct totals for ratio columns, subtotals, conditional formatting, headers that follow parameters, and clean Excel or CSV downloads. It is plain HTML and JavaScript with no build step. Data never leaves the viewer's browser.

![Totals Table showing Sample - Superstore sales by Category and Sub-Category, with category subtotals (Office Supplies collapsed), each Sales value with its % of total underneath and data bars, and each Profit Ratio with its Profit underneath, threshold colors with symbols and a ratio total of 12.6% computed as Profit ÷ Sales](screenshot.png)

![The Format window open on Columns, with the list of columns on the left and Profit Ratio's total, number format and threshold colors on the right](screenshot-format.png)

## Why

Tableau's own tables total a ratio like `SUM([Profit]) / SUM([Sales])` correctly, because Tableau computes the total from the underlying data. A viz extension can't do that: Tableau sends it each row's values already aggregated, so it sees the Profit Ratio but not the Profit and Sales behind the total. Table extensions usually sum or average those ratios instead, and neither is right:

| | Sales | Profit | Profit Ratio |
|---|---:|---:|---:|
| Order A | $100 | $10 | 10% |
| Order B | $300 | $60 | 20% |
| Sum of the ratios | | | 30% (wrong) |
| Average of the ratios | | | 15% (wrong) |
| **Totals Table** | **$400** | **$70** | **17.5%** (Profit ÷ Sales) |

Totals Table rebuilds each ratio's total from its parts (Profit ÷ Sales, with both on the Detail shelf), at every level of subtotals, and lets you pick how each other column totals.

## Highlights

- Correct totals: ratios total from their parts; any column can total as a sum, average, median, min, max, count, distinct count or weighted average, or not at all
- Up to three levels of collapsible subtotals, top or bottom N with an "Other" row, % of total, % of group, rank, running totals and column comparisons
- Conditional formatting in colorblind-safe colors: thresholds with ✓ ! ✕ symbols, color scales, data bars, colors by value and duplicate flags
- Stacked cells: show related values together without adding columns, such as Profit under Profit Ratio, % of total under Sales or Category under Sub-Category, each line keeping its own totals
- Split rows by a field: a pie or 100% bar in each row shows its mix (such as Sales by Segment), with every other column rolled up correctly
- Trends: a small trend over a date field (such as Sales by month) in each row, as a column of its own or as a line under each number, even when the table reports a shorter date range than the trend shows
- Headers that follow parameters, and columns that hide themselves for chosen parameter values
- Viewers can sort, filter, search, freeze, resize and save their own layouts
- Excel downloads that match the screen (real numbers, colors, subtotal outline) and raw CSV for further work
- Keyboard navigation and screen-reader support
- Runs entirely in the browser: no data leaves the dashboard, and there are no analytics or cookies

## Get started

**Requirements:** Tableau 2024.2 or later (Desktop, Server or Cloud), which added viz extensions.

1. Download [TotalsTable.trex](https://github.com/LuigiCicciari/totals-table/raw/main/TotalsTable.trex). It's a small manifest that points to the hosted copy on GitHub Pages, so there is nothing to install.
2. In a worksheet, open the Marks card type menu, choose **Add Extension** → **Access Local Viz Extensions**, and pick the `.trex`. Tableau keeps the extension's address in the workbook, so the `.trex` is only needed when adding it.
3. Drag fields onto **Detail** in the order you want the columns. Fields that are only on **Tooltip** are left out of the table. Open the settings with **Format Extension** on the Marks card, or the gear icon. Settings are saved in the workbook. **How to use Totals Table** at the top of Format opens this guide.

On Tableau Cloud or Tableau Server, a site admin must first add `https://luigicicciari.github.io/totals-table/index.html` to the allowed extensions.

For a ratio column to total correctly, both of its parts (for example Profit and Sales for Profit Ratio) must be on the Detail shelf; they can be hidden in the table. Tell Totals Table which columns are ratios in Format → Columns, or with a rules file (see [Totals rules](#totals-rules)).

Totals Table never guesses a total it can't be sure of. Without a rule, sums and counts add up and minimums and maximums carry over (counts add up correctly when the rows don't overlap). Any other column, such as an average, a calculation like Profit Ratio, a distinct count or a median, shows "Not set" in the totals row to authors, and a blank to viewers, until you choose how it totals: click "Not set" to go straight to that setting. Tables set up before 1.8.1 keep their old totals, where those columns summed; Format offers the safer behavior as an option.

Workbooks load the extension from the hosted copy, so every workbook gets each new version as soon as it's published here. [CHANGELOG.md](CHANGELOG.md) lists what changed, and a new major version (2.0) means something existing changed. To control when updates arrive, [host your own copy](#hosting-your-own-copy).

To swap an existing table viz extension for this one, duplicate the worksheet and change the Marks card type on the copy. Detail-shelf fields carry over; column widths, order and names need setting again.

## All features

**Table**
- Columns: drag to reorder, move first/left/right/last, hide, show/hide picker, resize (double-click a header's right edge to fit the contents), rename/reset name
- Rows load A to Z by the text columns on the left, like a crosstab. Click a header to sort (text A to Z first, numbers largest first). Shift-click more headers, or use Then sort in a column's menu, to sort by several columns; headers show the sort order as small numbers. Viewers can always sort
- Optional values shown last (Format → Totals and layout): catch-all values like "Other" or "Unknown" sort after everything else in their column, in any of the text columns on the left that set the default order (such as Region, State, City). A Region called "Unknown" comes last, and a city recorded as "Texas Other" comes last among the Texas cities. Matching is by whole word, ignoring case, so "Other" doesn't match "Mother". Sorting then treats them like any other row, unless the author ticks "Keep them last even when the table is sorted"
- Optional filter row under the headers and optional search box, both turned on in Format → Viewers.
  - Text columns: a box that matches by contains, starts with or exact. With the filter row set to "Type, or pick from a list of values", a ▾ button next to it opens the column's values with a row count for each, a search box, and Select all and Clear. Each tick applies at once, with no Apply button. The list shows only the values still in rows the other filters keep, as Tableau's "Only relevant values" does, and its first 1,000 values A to Z (search finds the rest; values you've changed always show). When the list is searched, the buttons say what they cover, such as "Select the 2 shown". Ticks and right-click Keep only / Exclude are the same filter, so either one shows in the other and in the chip above the table.
  - Date columns: a date range instead of a text box, with From and To (both days included) and quick ranges: Last 7 days, Last 30 days, This month and Last month. Quick ranges count from today in the viewer's browser, include today, and stay current when a saved layout is opened later. A quick range with none of the sheet's dates in it shows "no data" and can't be picked. A chip above the table shows the range. When Tableau sends a date at the week, month, quarter or year level (a Month or Week pill set to a full date), a period shows when any of its days is in the range, with that whole period's numbers: March 15 to 21 shows March's total, not those seven days. The week start and fiscal quarters follow the data. A calculation that returns a date, such as DATETRUNC('week', [Order Date]), carries no level Tableau tells the extension about, so its dates match exactly unless you set one: pick the column in Format → Columns and set its Date level for filters to Automatic, Exact dates, Week, Month, Quarter or Year. Only levels its dates fit can be picked (weeks all starting on the same day, months on the 1st), and if the data later stops fitting, the dates match exactly again and the date range says so.
  - Keyboard: Alt+Down opens a column's list or date range, Up and Down move through the values, Space ticks one, and Esc closes it and goes back to the box.
  - Numbers: min and max. Search highlights the matching text and shows how many rows match. Min and max are in the units the column shows (0.5 on a column shown in thousands means 500). Hiding a column, or switching its field with a parameter, clears its filters
- Totals row at the top or bottom of the table (Format → Totals and layout), with its own label if "Total" doesn't fit, for example "All regions"
- Frozen header and totals row. Parameter-driven columns are frozen by default; drag the freeze line or use "Freeze up to here"
- Optional subtotals by any text column, up to three levels deep (for example Region, then State, then City): use Subtotal by this column, then Add subtotal level on the next column. Every level uses the totals rules, so ratio subtotals stay correct. Click a group row to collapse it. Subtotal rows sit above their rows, or below them like a printed report (Format → Totals and layout → Subtotal rows): below, each group ends with a row such as "Furniture Total", which carries the collapse arrow, and with Show repeated values once the group's name shows on its first row. Collapse all in a level's column menu shows that level's subtotals, and Expand all opens it again. Sorting a number column orders the groups at every level by their subtotal and the rows within each group; sorting a subtotalled column orders that level by name
- Collapsed groups are remembered: what a viewer leaves collapsed stays that way on their next visit (without counting as a layout change), saved layouts keep their collapsed groups when saved or updated, and a whole level that was collapsed applies to new groups too. Authors can set which levels start collapsed for everyone in Format → Totals and layout → Subtotals
- Links: columns holding web addresses are clickable automatically and open in a new tab. This includes parameter-driven columns: when a parameter switches a column to a web-address field, it becomes clickable, and switches back to plain text afterwards. In Format → Columns, a link column can show a fixed label (such as "View") instead of the address, or any text column can link to a web-address column, so a name opens its page while the address column stays hidden. Only http and https addresses become links
- Stacked cells: show related values together without making the table wider. A column can show up to two more lines under its own value, to add context, compare metrics or make a table more compact: for example Profit under Profit Ratio, % of total under Sales, or Category under Sub-Category.
  - Set up: in Format → Columns, choose a Second line and, if you like, a Third line. The list suggests % of total and % of group for columns that add up, and the two parts of a ratio. Show ratio parts under ratio columns sets up every ratio column at once.
  - Correct totals: each line totals and subtotals by its own rule, so a ratio line is recalculated from its parts, never added up.
  - Display: the column's own value stays prominent, with smaller lines under it. The header tooltip names every line. Sorting, filters and conditional formatting use the column's own value, and search also finds values in the lines. A sort or Top N on a field keeps working after it moves under another column, and its header shows the line's name with the arrow, such as "▼ Profit"; a column's menu can sort by each of its lines; subtotals by a field and its conditional formatting don't carry over to a line, and Format says so when you choose it.
  - Space and downloads: fields shown as lines don't need columns of their own, and hiding the column brings them back. A line whose field leaves the sheet is skipped and comes back with the field; Format shows it as "(not on the sheet)" so you can clear it. % of total and % of group lines get their decimals under that column's Number format in Format → Columns. Rows switch to Tall when a line is added. Copies and Excel or CSV downloads put each line in a column of its own, except trend lines, which are left out.
- Split rows by a field: show each row's mix as a small chart without a column per value. Put a field such as Segment on the sheet, then pick it in Format → Charts and details → Split rows into a chart. Its rows roll up into one row each (one per Sub-Category, for example), so the table has fewer rows: Format shows how many, such as "Splitting by Segment combines 51 source rows into 17 table rows". A chart column, named after the field and placed where the field was, shows each row's Sales by Segment.
  - Correct totals: every number column rolls up its split rows by its own totals rule, so ratios like Profit Ratio are recalculated from their parts, and subtotals and the totals row match a table without the split. Sums, minimums, maximums, ratios and weighted averages roll up. An average, count, distinct count or median stays blank on every row, in totals and in downloads, rather than show a wrong number, since it can't be worked out from rows that are already totals.
  - Chart: a pie, or a 100% bar that fills the cell. It splits the number you choose (it must total as a Sum, such as Sales), else the first column that does. With no such column the charts are empty, and the header and Format say why. Negative amounts are left out of the chart, and the breakdown says so. Charts like this read best with about 6 values or fewer; with more, Format suggests grouping the smaller values into Other in Tableau (a group or a calculated field), but doesn't stop you. A field with more than 60 values still charts, but Sort by share of and color pins aren't available for it (a share sort chosen earlier is kept). On a large table, Format counts table rows only for the field you split by; save to see the count for another field.
  - Breakdown: hover a chart, or move to it with the keyboard, for a larger chart with each value's share and amount, largest first (past 12 values, the rest are summed in one line). The header shows which color is which. Screen readers hear the same breakdown, such as "Segment: Consumer 50%, Corporate 30%, Home Office 20%". Tableau's own tooltip is off for split rows, since each row combines several marks; clicking a row still selects all of its marks for dashboard actions.
  - Settings on the split field carry over to the chart column: Hide when, Header from parameter and its column group.
  - Sorting: the chart column sorts rows by one value's share, the largest value overall unless you pick one under Sort by share of. Top N, filters and subtotals work on the rolled-up rows.
  - Colors: Format → Table appearance → Chart colors. Totals Table can't read a workbook's color palettes, so it starts with a default palette; Import palette file… reads your Tableau Preferences.tps (in My Tableau Repository) and lists its palettes to choose from, or paste color codes. Pin a color to any value to keep it, whatever the palette. When a split has more values than colors, colors repeat in both the pie and the bar; Format and the breakdown warn about it.
  - Downloads and copies: a chart can't go in a spreadsheet cell, so Excel, CSV and copies get one column per value instead (Segment Consumer, Segment Corporate, Segment Home Office) with its amount, and totals and subtotals that add up.
- Trends: a small line or column chart of a number over time in each row, such as each Sub-Category's Sales by month. Set them up in Format → Charts and details → Trends.
  - Set up:
    1. Put a date on Detail as a full date: in its pill menu, pick the lower Month or Week, the one whose example includes the year (such as May 2026), or use a calculation that returns a date. Pick it as the **Date field**; Format lists it under the field's own name, such as Order Date. Use a date format that includes the year, since periods that show the same text are combined. Its values become the trend's periods instead of rows of their own: each row combines its periods, and every number column rolls up correctly, as with Split rows by.
    2. Show the trends as columns, as lines under numbers, or both. **Trend columns:** tick each number to get a column of its own, such as Sales and Profit Ratio. It's named after its number's header (Sales trend), takes the date field's place in the table, hides when its number is hidden, and can be moved and renamed from its menu. **Trend lines:** click **Add under every sum or ratio column**, or pick **Trend by** your date field, such as Trend by Order Date, as a column's Second or Third line. **Chart** draws each trend as a line or as columns. The row height goes up to Tall so the line shows.
  - What a trend shows: the number in each period, earliest to latest, the same periods on every row. The totals row and subtotal rows show their own trend. A sum, such as Sales, adds up each period, and a period with no rows is 0. A ratio, such as Profit Ratio, is worked out in each period from its parts, and a period with no rows, or whose denominator adds up to zero, is a gap. To show those periods as 0 instead, as ZN() does in Tableau, set **Periods with no value** to Show as 0: every trend then draws one line across all its periods, and hovers and downloads show 0 for them.
  - Reading a trend: hover it, or move to it with the keyboard, for a larger chart with each period's value (the latest 12 past that), the change from the first period to the last, and the highest and lowest. Screen readers hear the same summary. On a line, a dot marks the latest period and a period with gaps on both sides gets a small dot of its own; with columns, the latest period is darker. A gray line marks zero when values go both above and below it. Each row is on its own scale, so its shape shows; Scale → One scale for all rows compares sizes instead (the totals and subtotal rows keep their own scale).
  - Sorting a trend column orders rows by the latest period's value, or by the change over the range (Trend columns sort by).
  - Color: the Trend color under Trends, or the first chart color when none is set.
  - Downloads and copies get one column per period for each trend column (Sales trend October 2025, Sales trend November 2025, ...). Trend lines are left out; each column keeps its own value.
  - Past 60 periods a trend still draws, but Format suggests a coarser date level, such as months instead of weeks.
  - Change over a trend: an arrow and a percentage, such as ▲ 12%, from the first period to the latest or from the period before to the latest (**Change compares**, under More trend options). Tick **Show the change beside each trend line**, or pick **Change over the trend** as a column's Second or Third line. It isn't shown in trend columns. The arrow has no color until you say which direction is good for that number, such as Up is good for Sales. A trend that starts at 0 has no percentage, so its change is blank. Downloads leave change lines out.
- Row details: a › button on each row opens a panel beside the table with more about that row, without adding columns. Turn it on in Format → Charts and details → Row details.
  - What it shows: the fields you tick under **Also show**, such as Quantity and Ship Mode; the row's numbers broken down by one field, such as Sales and Profit by Segment, with the row's own numbers underneath; a larger version of the row's pie; and its trends on a line each, with the latest value and the change. Hover a trend, or Tab to it, for its periods.
  - Opening it: click ›, right-click the row and choose Show details, or press Enter on it. Clicking a row still selects its marks, and an open panel follows the row you click or move to with the arrow keys. Esc or ✕ closes it. Subtotal and total rows have no details.
  - The fields need to be on Detail. Ticked fields leave the table and show only in the panel. Rows that differ only by a details text field combine into one, even when a number such as Year also tells them apart, each number by its own totals rule, so an average, count, distinct count or median that can't be worked out from several rows stays blank in the table and shows – in the panel. A ratio does too until its Total is set to Ratio. A field with many values per row, such as a customer name, makes Tableau send more rows, so the table takes longer to load.
  - The panel is 340 pixels wide and widens into any space the table leaves empty. The breakdown's headings and bottom row stay in view as you scroll it, and a note such as "2 more columns →" shows when some are out of sight.
  - The breakdown shows the 50 largest values (dates in date order), then how many more there are. Downloads and copies leave the details out.
- Trends with two date ranges: often the table reports one date range while the trend shows more, for example a table for the week a viewer picks with a trend of the 6 weeks up to it. Totals Table only sees the rows Tableau sends it, so both ranges have to reach the sheet, and each row needs to say which range it's in. On Superstore, with two Date parameters you create, Start Date and End Date:
  1. Create `In range`: `[Order Date] >= [Start Date] AND [Order Date] <= [End Date]`.
  2. Create `Trend weeks`: `[Order Date] > DATEADD('week', -6, [End Date]) AND [Order Date] <= [End Date]`. Any True/False calculation works, so the trend can follow its own parameters or end today instead.
  3. Create `Keep row`: `[In range] OR [Trend weeks]`. Filter the sheet to Keep row = True, instead of filtering it to In range.
  4. Put In range and Trend weeks on Detail, and Order Date as a full date at the Week level (the lower Week in its pill menu).
  5. In Format → Charts and details, open Two date ranges and set **Rows the numbers count** to In range and **Trend rows** to Trend weeks. Under Trends, set the Date field to Order Date, and pick trend columns or lines.

  The number columns, totals, subtotals and Split rows by charts now count only the In range rows, so they match a table filtered to In range; a row with nothing in range is left out, and so is its history from the totals and subtotal trends, which count only the rows the table shows. If the field picked under Rows the numbers count leaves the sheet, the table shows no rows and says why, rather than counting rows it was told to leave out. The trends use only the Trend weeks rows, so a week at the edge of Trend weeks shows only its days inside it. A field marks a row when its value is True, Yes, 1, Current, Selected or This period, in English. Format lists a field there only if its other values are False, No, 0, Prior, Previous, Comparison or blank, so a text calculation that returns "Current" or nothing works too, but one that returns "Current" or "Past" doesn't. Leave Trend rows on All rows on the sheet to have the trends use every row on the sheet. A True/False field on Detail that isn't picked in either place still splits each row in two, like any other text field.
- Group headers: a shared label over related columns, such as "Sales" over Sales, Profit and Profit Ratio, and "Orders" over Quantity and Discount. Set them in Format → Columns, or with New group / Add to group in a column's menu. Drag a group header to move the whole group; it drops only between groups, never inside one, and the table scrolls when you drag near its edge. The group's menu also has Move group left, right, to start and to end. Membership is fixed by the author, so a column moved out of its group keeps its label above it in the new spot. When viewers can change the layout, they can turn group headers off from the group's menu or the show/hide columns picker. Excel gets merged group header cells
- % of total: any column that sums can get a companion "% of total" column from its menu. Shares are of the filtered total, and subtotal rows show each group's share
- % of group: with subtotals on, a column that sums can also get a "% of group" column. Each row shows its share of its own group (for example each Category's share of its Region), and each subtotal row its share of the level above, so each group adds up to 100%. Without subtotals it shows the share of the total
- Top or bottom N from a number column's menu (5, 10, 20, 50 or any number): for example the top 10 cities by Sales, with the rest combined into an "Other" row that totals them with the usual rules and opens to show them. With subtotals, each group gets its own top rows and Other row. Totals still include every row, zeros and blanks never make the top, and a chip turns it off. Excel matches the screen; CSV keeps every row
- Table calculation columns from a number column's menu, each placed next to its column and downloaded like any other:
  - Rank (largest = 1 or smallest = 1) across the filtered rows; ties share a rank. Zeros always rank last, whichever direction is best, since a zero usually means no activity (such as $0 Sales for a city with no orders); blanks get no rank
  - Running total, in the order rows are shown (for columns that sum)
  - Compare with another column: difference (this − that) or % difference ((this − that) ÷ that). Totals and subtotals compare the two columns' own totals, so ratio columns compare correctly
- Keep only / Exclude: right-click a cell (or a range in one column) to filter the table to those values or remove them. A chip above the table shows each one; click it to remove. With two or more filters on, counting the filter row and search, a **Clear all filters** chip removes them together. Like the filter row, these only affect the table, never Tableau's filters, and clear when the page reloads
- Column stats from any column's menu: rows, blanks, sum (only for columns that total by summing), average, median, min and max (with the row they come from) and the table total for numbers; distinct values and the most common for text; earliest, latest and distinct days for dates. Stats cover the filtered rows only, never totals or subtotals, and can be copied
- Right-click to copy cells, cells with headers, or the whole table (data rows only, in on-screen order). Tableau Desktop keeps Ctrl+C for itself, so right-click is the reliable way
- Tableau tooltips on hover, mark selection on click (Ctrl/Cmd-click adds), so dashboard actions keep working. Click the row again, click any empty space in the table, or press Esc to clear the selection
- Only the rows on screen are drawn, so large tables scroll smoothly. Rows appear while the rest are still loading
- The info icon shows the version Tableau is running, such as "Totals Table 1.14.0" (so you can tell when an update has reached Cloud; see [CHANGELOG.md](CHANGELOG.md) for what changed in each version), and load timing, split into Tableau query time and load/draw time
- Column descriptions (optional, Format → Columns, under More options): a short note such as "Profit after discounts" shows in the header tooltip and is read by screen readers. For a column whose header follows a parameter, describe the column in general, since the same note shows for every field it switches to
- Show repeated values once (opt-in per text column, Format → Columns): like a printed report, Region shows "West" on the first of its rows and is blank below it, with no line through the block. A value only hides when every ticked column to its left also repeats, so "Oregon" still shows under West. Group rows start a new block, and the first row on screen always shows its values while scrolling. When the column is also the one the subtotals group by, the row right under its subtotal row is blank too, since the subtotal row already names it. Screen readers, copy and Keep only still use every value. Excel matches the screen (blank repeats, so Excel's filter buttons are left off, as with subtotals); CSV keeps every value
- Hovering a header shows its name, how it totals when that isn't a plain sum (for example "Profit ÷ Sales" for Profit Ratio, taken from the totals rules), and its sort. The column menu adds the total and any formatting rule (authors also see the original field name)
- When filters leave no rows, the table says so and offers Clear filters

**Totals**
- Ratio columns total as a ratio of the summed parts, not a sum of ratios. Divide by zero gives a blank
- Weighted averages (opt-in, Format → Viewers → "Also let them total a column as a weighted average"; viewers also need to be able to change the layout): a column menu's "Total as weighted average…" totals that column as Σ(value × weight) ÷ Σ(weight) using a chosen number column, for example Discount weighted by Sales. A rule of thumb: weight by whatever the number is "per". The choice is saved with each person's layout (an author's choice is the starting point for viewers), the header shows a small "wtd" mark, and the tooltip names the weight. Weights that add up to zero or less leave the total blank
- Totals and subtotals follow the table's own filters
- Subtotal rows can be left out for groups of a single row, where they would only repeat that row (opt-in, Format → Totals and layout). The row stays in its place, on screen and in Excel
- Totals come from rules imported into each workbook (see below), then per-column overrides: Auto, Sum, Average, Min, Max, Median, Count, Distinct count, Ratio (A ÷ B × multiplier) or None
- Text columns can total too, as Count (rows with a value) or Distinct count (different values), for example 793 customers under Customer Name. Counts show as whole numbers in any column, on totals, subtotals and in Excel. "Total" moves to the first text column that isn't showing a count

**Conditional formatting** (Format → Columns → Color)
- Thresholds: good / watch / bad bands for any number column, with "higher is better" or "lower is better". Cut-off values can be fixed or come from a parameter, so a goal set on the dashboard recolors the table live
- Color scales: a gradient across the 5th to 95th percentile of what's on screen, good-to-bad or a single color
- Data bars: a bar behind each number, sized to the largest value on screen
- Whole-row colors (opt-in): thresholds and colors by value can color the whole row instead of one cell. Choose "whole row" under "Color the". For example, tint every row red where Discount is above 20%, or every "Same Day" order. The ✓ ! ✕ symbol stays in the cell that set the color. When several columns color the same row, the leftmost one wins, and other columns' own cell colors still show on top. Excel fills the same rows
- Colors by value (text columns, opt-in): list values and pick a color for each, for example Superstore's Segment with "Consumer" in blue, "Corporate" in green and "Home Office" in gray. It matches the whole value shown, ignoring capitals, and colors either the background or the text. The value itself is the label, so the meaning never depends on color alone
- Flag duplicates (text and number columns, opt-in): a value that appears more than once gets a light purple tint and its count, for example "×2 CA-2016-152156", so a repeated Order ID stands out. Screen readers hear "Appears 2 times". Text matches ignoring capitals, numbers match by value, and blanks are never flagged. It counts the rows that match the current filters and search, including rows inside closed groups or under Other. Excel shows the same tint and count. A column that flags duplicates always shows its values, even with "Show repeated values once" ticked
- Accessible by design: the colors are colorblind-safe (checked under protan, deutan and tritan simulation), text contrast stays above 5:1 on the table's own backgrounds (colored text on a row tinted by another column can be lower), and thresholds show ✓ ! ✕ symbols (on unless the author turns them off) plus screen-reader text, so meaning doesn't depend on color alone. Screen readers hear "On target", "Watch" or "Off target"
- Totals and subtotals stay plain unless turned on per column. Thresholds can also color totals and subtotals only, leaving the rows plain. Formatting recalculates with filters
- When viewers can change the layout, those who find it distracting can choose Hide colors from a column's menu. Like other viewer changes, it's saved in their own browser and undone by Reset, and their downloads match what they see
- Excel keeps the colors and symbols (the cells stay real numbers), and data bars become Excel's own data bars

**Style** (Format → Table appearance; each column's own format is under Columns)
- The whole table's look: text size, row height (compact, normal, roomy, tall, or custom from 40 to 200 pixels), text color, header background and text color, bold or wrapped headers, row and column lines, alternating row shading, totals and subtotal colors and bold, how negative numbers show (-1,234, (1,234), or either in red), and an accent color for selection and links
- Everything starts at the original design, so nothing changes until it's set. Colors come with a short palette of readable choices or any #RRGGBB code, and each one shows its contrast, warning below 4.5:1
- Per-column overrides: alignment, bold, number style (number, currency, percent), decimals, units (K, M, B, or Auto from the column's largest value) and negatives. Difference and running total columns follow their source column's format
- Excel downloads follow the header, totals and subtotal colors, conditional formatting colors, bold, alignment and number formats (red negatives use Excel's own red); text size and row height are screen only

**Headers from parameters**
- If a field and a parameter share a name (for example a calculated field "Column 1" driven by a parameter "Column 1"), the header shows the parameter's current value and updates live. Parameters copied into sets with a dotted prefix also match: "Column 1" finds "east.Column 1" when there is no plain "Column 1". A prefix counts only when at least two parameters share it, so a lone "Target.Sales" never takes over a "Sales" column. Once a prefixed parameter is chosen for any column under Header from parameter, Auto only uses that prefix. If several prefixed sets fit and none is chosen, Auto links nothing rather than guess. The extension can't see calculation formulas, only names, so a parameter with the same name as the field always wins, even if the formula uses a different one. Format shows which parameter each column follows
- A column whose parameter is set to "(none)", "None" or nothing is hidden automatically (Format → Totals and layout can turn this off; viewers then see the parameter's value as the header)
- Empty values can show as any text you choose, separately for text, numbers and dates (Format → Totals and layout)
- Hide when: any column can also hide itself while a chosen parameter has one of a list of values, for example a True/False parameter "Show Discount" set to False, or a list parameter "View" set to "Summary". Set it in Format → Columns. It updates live, keeps the column out of viewers' show/hide list and downloads while hidden, and the column's % of total, rank or other calculation columns hide with it
- Any column can be linked to a different parameter, or unlinked, in Format → Columns

**Downloads**
- Excel, CSV or both (both shows a small menu)
- What is on screen: visible columns, in order, with the current sort and filters
- Links come out as clickable hyperlinks in Excel and as plain text or addresses in CSV
- Excel: plain values, never formulas; Tableau's number formats carried over ($, %, thousands, decimals, K/M/B), including non-US styles such as "1.234,56 €" (Excel shows the decimal and thousands separators of the computer that opens the file; the currency position and spacing are kept); real dates, including text columns that hold ISO dates (such as `STR([Date])`); bold header and totals; frozen header and frozen columns
- CSV: raw data only. Every row, never totals or subtotals. UTF-8, numbers at full value (not rounded to what the table shows) so pivots and recalculated ratios match the dashboard, the same values the Excel download stores, dates as `yyyy-mm-dd` (date-times as `yyyy-mm-dd hh:mm:ss`)
- Excel's totals row and subtotal rows can each be left out (Format → Viewers → Downloads)
- Collapsed subtotal groups never hide rows from a download. In Excel, subtotal rows sit above or below their rows as on screen, grouped with Excel's +/- outline (one outline level per subtotal level, so Excel's 1 2 3 buttons collapse to each level), and groups collapsed in the table start collapsed in the file
- File name template with `{sheet}`, `{date}`, `{time}` and `{param:Parameter Name}`
- "Download info" tab (opt-in, Format → Viewers → Downloads): Excel files get a second tab listing the sheet, when it was downloaded, the layout, how many rows are shown, the table filters and search, Keep only and Exclude, top or bottom N, the sort and the subtotals, all by column header. Dashboard filters set in Tableau are already applied to the data, so the tab doesn't list them

**Keyboard and screen readers**
- The table is one Tab stop (the filter boxes, when shown, are their own Tab stops). Arrow keys move between cells, Home and End go to the start and end of a row, Ctrl+Home and Ctrl+End to the first and last cell, and Page Up and Page Down move a page at a time
- On a header, Enter or Space sorts (with Shift, it adds the column as the next sort) and Alt+Down Arrow opens the column's menu. On a group header, Enter opens its menu
- On a filter cell, start typing or press Enter to use the filter box. Enter goes back to the table, as do Up and Down in a text box and Esc in an empty box (number boxes keep Up and Down for stepping)
- On a row, Space selects it like a click (Ctrl+Space adds to the selection), Enter opens and closes a subtotal or Other row and opens a link (on other cells it opens the row's details when they're on, and otherwise does nothing), and Shift with the arrow keys highlights cells to copy with Ctrl+C. Shift+F10 or the Menu key opens the cell menu (Keep only, Exclude, copy)
- Menus move with the arrow keys, and Esc closes them and returns to where you were
- Screen readers hear a grid with column headers, row and column positions, sort direction, selected rows and open or closed groups. Sorting, opening and closing groups, row counts and copies are announced
- The focus outline shows only while the keyboard is in use. Clicking, dragging and menus work as before; after clicking in the table, the arrow keys and Space act on cells, as in a spreadsheet, instead of scrolling

**Viewer layouts**
- When "Let viewers change the layout" is on, a viewer's changes (column order, hidden columns, widths, names, freeze, sort, subtotals, % of total columns, hidden colors, hidden group headers and weighted-average choices) are saved in their own browser only. A "Custom layout · Reset" chip appears so they can return to the published layout
- Undo: the ↶ button in the toolbar, or Ctrl+Z (Cmd+Z on a Mac) with the table in use, steps back through the last 20 layout changes: moved, hidden, resized, renamed or sorted columns, subtotals, Top N, calculation columns, switching saved layouts and Reset. Point at the button to see what it will undo. Filters that a change removed, such as by hiding their column, come back with it. Filters, collapsed groups and changes made in Format aren't steps of their own, saving in Format starts Undo over, and steps are forgotten when the page reloads
- Saved layouts: viewers can save named layouts (for example "Weekly review" or "Top regions") from the Layouts button and switch between them, update or undo changes to one, rename or delete it, or go back to the published layout. The chip shows which layout is active and whether it has been edited. A saved layout also remembers the parameters that decide what columns show (those linked to a column header or used by Hide when rules) and sets them again when it is chosen; date ranges and other parameters are never saved or changed. It also keeps the table filters (filter row, value lists, date ranges, Keep only and Exclude) and brings them back; layouts saved before 1.11.0 leave the current filters as they are
- Shared layouts: authors can save named layouts in the workbook from the Layouts button while editing (for example "Summary" and "Detail"). Every viewer sees them in their Layouts menu under Shared, above their own, can switch to them, and can save their own copies. Shared layouts carry the same column arrangement, column parameters and collapsed groups, and authors can export them or import a layouts file into them. Viewers can't change or delete shared layouts. Shared layouts need "Let viewers change the layout" turned on
- Layouts live in the viewer's browser only, and the Layouts menu says so plainly: private windows, other computers and clearing cookies and site data won't have them. Export layouts saves them all to a small file that Import brings back on any browser or computer, or shares with a teammate. The file is for Import, so it records columns and settings by their field and parameter names. The first save shows a one-time tip about exporting, and if a browser blocks saving, the menu explains that too

## Totals rules

Rules live in each workbook's extension settings. Keep your master rules file somewhere private and import it with Format → Totals and layout → Totals rules file → Import rules file. Nothing about your rules is stored in this repository.

```json
{
  "version": 1,
  "rules": [
    { "when": { "equals": "Profit Ratio" },  "total": { "type": "ratio", "numerator": "Profit", "denominator": "Sales" } },
    { "when": { "endsWith": " per Order" },  "total": { "type": "ratio", "numerator": "{rest}", "denominator": "Orders" } },
    { "when": { "equals": "Discount" },      "total": { "type": "avg" } }
  ],
  "default": { "type": "sum" }
}
```

This example uses fields from Tableau's Superstore sample data, where `Orders` is a calculated field for `COUNTD([Order ID])`. With these rules, Profit Ratio totals as total Profit ÷ total Sales, "Sales per Order" and "Profit per Order" total as their measure ÷ Orders, Discount averages, and everything else sums.

- `default` sets how every column that no rule matches totals, as in the example. Leave it out to keep the safe behavior: sums and counts add up, minimums and maximums carry over, and anything else waits for you to choose
- `when` takes one of `equals`, `startsWith`, `endsWith` or `contains`, matched against the field name without its aggregation (`AGG(Profit Ratio)` is matched as `Profit Ratio`), ignoring case
- `{rest}` is the rest of the name after the matched part: `Sales per Order` with `endsWith: " per Order"` gives `Sales`
- Column lookups accept singular or plural, so `Order` finds an `Orders` column
- If a name fits more than one number column (for example `SUM(Sales)` and `AVG(Sales)` both show as Sales), the one SUM among them is used; otherwise the total is left blank until you choose its fields in Format. Naming the full field (`AVG(Sales)`) always picks that one
- The first matching rule wins, so put exceptions above general rules
- Both parts of a ratio must be on the Detail shelf. They can be hidden in the table and still feed the total. If one is missing, the total is blank and Format shows why
- `type` can be `sum`, `avg`, `min`, `max`, `median`, `count`, `countd` (distinct count), `ratio` or `none`. Text columns only take `count` and `countd`
- A column whose header follows a parameter matches rules on the header it shows first, then on its field name. If "Column 1" shows Profit Ratio, it totals as Profit ÷ Sales, and when the parameter switches it to Discount, it averages. A ratio part can also be a column whose header shows that name
- A rule can add an optional `format`, which the column uses alongside its total: `{ "when": { "equals": "Profit Ratio" }, "total": { ... }, "format": { "kind": "percent", "dec": 1 } }`. Keys are `kind` (`number`, `currency`, `percent`), `dec` (0 to 20), `units` (`none`, `K`, `M`, `B`, `auto`) and `neg` (`minus`, `parens`, `red`, `redparens`). Anything set for the column in Format wins over the rule. This is most useful for parameter-driven columns, where one column shows different fields

## Hosting your own copy

Some organizations don't allow extensions that load from outside their network, for example on Tableau Server behind a firewall. Totals Table is a set of static files with no server code, and it makes no network calls of its own: everything it needs, including the Excel library, loads from its own folder, and data never leaves Tableau and the viewer's browser. To host it yourself:

1. Copy `index.html`, `format.html`, `icon.png` and the `src`, `css` and `lib` folders to any web server your Tableau users can reach. Tableau requires HTTPS for extensions (except on `localhost`).
2. Make a copy of `TotalsTable.trex` and change its `<url>` to the address of your `index.html`, for example `https://intranet.example.com/totals-table/index.html`.
3. Add that address to the allowed extensions on Tableau Server or Tableau Cloud, and use your `.trex` when adding the extension.

Your copy only changes when you copy newer files to it. The version shows in the info icon, and CHANGELOG.md lists what changed.

## Status

Tested in Tableau Desktop and Tableau Cloud with each release. [CHANGELOG.md](CHANGELOG.md) lists every change.

## Privacy

Data never leaves the browser, and there are no analytics or cookies. See [PRIVACY.md](PRIVACY.md).

## Support

Found a problem or have an idea? [Open an issue on GitHub](https://github.com/LuigiCicciari/totals-table/issues) with your Tableau version (Desktop, Server or Cloud), your browser, what you did and what you expected. A screenshot helps. Please leave out any confidential data. Support is best effort, from one maintainer.

To report a security problem, email tableau@cicciari.com instead of opening a public issue.

## License

Free and open source under the [MIT License](LICENSE): use it, change it and share it, including at work, as long as the copyright notice stays with it. Bundled libraries keep their own licenses (see Libraries below). [TERMS.md](TERMS.md) sums up the terms of use in plain words.

## Versions

Versions follow Semantic Versioning (MAJOR.MINOR.PATCH). [CHANGELOG.md](CHANGELOG.md) lists what changed in each one.

## Libraries

- Tableau Extensions API 1.17 (Apache 2.0)
- ExcelJS 4.4.0 (MIT), loaded only when someone downloads Excel

See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) for copyright notices and license texts, including the packages bundled inside ExcelJS.
