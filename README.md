# Unified Link Suggest

> [!WARNING]
> This plugin is vibe-coded: an AI (Claude) wrote the code. It comes with no warranty, so use it at your own risk and keep backups of your vault.

An Obsidian plugin that puts files, aliases and headings from the whole vault in one `[[` menu, so you don't have to search `[[` and `[[##` separately.

## Usage

Type `[[` and start searching:

- `[[eig` finds a heading "Eigenvalues" in any note.
- `[[linear eigen` matches the note name and the heading together.
- With nothing typed yet, you see recent files, then the current note's headings, then the rest.

Headings are tagged `H1` to `H6`. Links follow your vault's link format settings.

`[[Note#`, `[[##`, `^` and `|` still open Obsidian's built-in menus. Typing `#`, `^` or `|` completes the highlighted entry first.

## Settings

**Show only the heading in heading links** (on by default): inserts `[[Note#Heading|Heading]]`, which reads as just "Heading". Turn it off to insert `[[Note#Heading]]`, which shows the note name too.

## Installation

Copy `main.js` and `manifest.json` from the latest release into `<vault>/.obsidian/plugins/unified-link-suggest/`, then enable the plugin under Settings → Community plugins.

## Good to know

- To appear ahead of the built-in menu, the plugin reorders Obsidian's internal list of suggesters. That list is undocumented, so an Obsidian update could break this.
- It makes no network requests and only changes the link you are inserting.

## Development

`main.js` is plain JavaScript with no build step. Run the tests with `node test/test.js`.

## License

[MIT](LICENSE)
