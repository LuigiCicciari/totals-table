# Privacy

Totals Table runs entirely in the viewer's web browser, inside Tableau.

## Your data

- The extension reads the summary data of the worksheet it's on, through Tableau's Extensions API, and draws the table from it in the browser.
- That data is never sent anywhere. The extension makes no network calls of its own: everything it needs, including the Excel library, loads from the same place as the extension itself.
- Excel and CSV downloads are built in the browser and saved straight to the viewer's computer.
- There are no analytics, no tracking and no cookies.

## What is stored, and where

- **Table settings** an author chooses in Format are saved in the Tableau workbook, like any other extension settings.
- **Viewer layouts** (column order, widths, which groups are collapsed, saved layouts and similar) are saved in the viewer's own browser storage for this site. They can include field names and a few values from the table, such as the names of collapsed groups and the filter values in a saved layout. They stay on that computer until the viewer clears site data for it. Export layouts writes them to a file only when the viewer asks.

## Hosting

The hosted copy is served by GitHub Pages at `luigicicciari.github.io/totals-table/`. Like any web host, GitHub receives the viewer's IP address and browser details when the extension's files are loaded, and handles them under the [GitHub Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement). No worksheet data is part of those requests.

Organizations that prefer not to load anything from GitHub can host their own copy (see "Hosting your own copy" in the [README](README.md)).

## Contact

Questions: tableau@cicciari.com
