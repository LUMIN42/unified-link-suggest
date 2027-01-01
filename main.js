"use strict";

const obsidian = require("obsidian");

const MAX_RESULTS = 100;
const RECENT_FILES_ON_TOP = 8;

const DEFAULT_SETTINGS = {
  headingAlias: true, // [[Note#Heading|Heading]] instead of [[Note#Heading]]
};

// Obsidian's own helper when available, otherwise strip characters that break links.
function cleanHeading(heading) {
  if (obsidian.stripHeadingForLink) return obsidian.stripHeadingForLink(heading);
  return heading.replace(/[#^|\\]|\[\[|\]\]|%%/g, " ").replace(/\s+/g, " ").trim();
}

// Display text for a heading link: unwrap links inside the heading and drop
// characters that would end the alias early.
function headingAlias(heading) {
  return heading
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/\||\[\[|\]\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

class UnifiedLinkSuggest extends obsidian.EditorSuggest {
  constructor(plugin) {
    super(plugin.app);
    this.plugin = plugin;
    this.limit = MAX_RESULTS;
    this.setInstructions([
      { command: "↑↓", purpose: "navigate" },
      { command: "↵", purpose: "insert link" },
      { command: "#", purpose: "headings of this note" },
      { command: "|", purpose: "display text" },
    ]);
    // Typing # ^ or | completes the highlighted entry first, like the built-in menu.
    for (const key of ["#", "^", "|"]) {
      this.scope.register(null, key, () => this.completeBeforeKey(key));
    }
  }

  onTrigger(cursor, editor) {
    const before = editor.getLine(cursor.line).slice(0, cursor.ch);
    // Once the query contains # ^ or |, this fails and the built-in menu takes over.
    const match = before.match(/\[\[([^\[\]#^|]*)$/);
    if (!match) return null;
    return {
      start: { line: cursor.line, ch: cursor.ch - match[1].length },
      end: cursor,
      query: match[1],
    };
  }

  collect() {
    const files = [];
    const headings = [];
    for (const file of this.app.vault.getFiles()) {
      const isNote = file.extension === "md";
      files.push({ type: "file", file, text: isNote ? file.basename : file.name });
      const cache = isNote ? this.app.metadataCache.getFileCache(file) : null;
      if (!cache) continue;
      for (const alias of obsidian.parseFrontMatterAliases(cache.frontmatter) || []) {
        files.push({ type: "alias", file, text: alias });
      }
      for (const h of cache.headings || []) {
        if (h.heading.trim()) {
          headings.push({ type: "heading", file, text: h.heading, level: h.level });
        }
      }
    }
    return { files, headings };
  }

  getSuggestions(context) {
    const query = context.query.trim();
    const { files, headings } = this.collect();
    return query
      ? this.search(query, files, headings)
      : this.browse(context.file, files, headings);
  }

  // Nothing typed yet: recent files, this note's headings, then everything by recency.
  browse(currentFile, files, headings) {
    const byRecency = (a, b) => b.file.stat.mtime - a.file.stat.mtime;
    const sortedFiles = files.filter((i) => i.type === "file").sort(byRecency);
    const isCurrent = (i) => !!currentFile && i.file.path === currentFile.path;
    return [
      ...sortedFiles.slice(0, RECENT_FILES_ON_TOP),
      ...headings.filter(isCurrent),
      ...headings.filter((i) => !isCurrent(i)).sort(byRecency),
      ...sortedFiles.slice(RECENT_FILES_ON_TOP),
    ].slice(0, MAX_RESULTS);
  }

  search(query, files, headings) {
    const fuzzy = obsidian.prepareFuzzySearch(query);
    const lower = query.toLowerCase();
    const multiWord = /\s/.test(query);
    const results = [];
    for (const item of files.concat(headings)) {
      let match = fuzzy(item.text);
      let tier;
      if (match) {
        const text = item.text.toLowerCase();
        tier = text === lower ? 4 : text.startsWith(lower) ? 3 : text.includes(lower) ? 2 : 1;
      } else if (item.type === "heading" && multiWord) {
        // "note heading" queries: some words from the note name, some from the heading.
        match = fuzzy(item.file.basename + " " + item.text);
        if (!match) continue;
        match = { score: match.score, matches: [] };
        tier = 0;
      } else {
        continue;
      }
      results.push({ ...item, match, tier });
    }
    const isHeading = (i) => (i.type === "heading" ? 1 : 0);
    results.sort(
      (a, b) =>
        b.tier - a.tier ||
        b.match.score - a.match.score ||
        isHeading(a) - isHeading(b) ||
        b.file.stat.mtime - a.file.stat.mtime
    );
    return results.slice(0, MAX_RESULTS);
  }

  renderSuggestion(item, el) {
    el.addClass("mod-complex");
    const content = el.createDiv({ cls: "suggestion-content" });
    const title = content.createDiv({ cls: "suggestion-title" });
    if (item.match) obsidian.renderResults(title, item.text, item.match);
    else title.setText(item.text);

    const folder = item.file.parent ? item.file.parent.path : "/";
    const note =
      item.type === "file" ? (folder === "/" ? "" : folder + "/") : item.file.path.replace(/\.md$/, "");
    if (note) content.createDiv({ cls: "suggestion-note", text: note });

    if (item.type !== "file") {
      const label = item.type === "heading" ? "H" + item.level : "alias";
      el.createDiv({ cls: "suggestion-aux" }).createSpan({ cls: "suggestion-flair", text: label });
    }
  }

  selectSuggestion(item) {
    const context = this.context;
    if (!context) return;
    const { editor, start } = context;
    const line = editor.getLine(start.line);
    const from = { line: start.line, ch: start.ch - 2 };
    // Also swallow the ]] that Obsidian auto-inserts.
    const to = { line: start.line, ch: context.end.ch };
    if (line.slice(to.ch, to.ch + 2) === "]]") to.ch += 2;

    const subpath = item.type === "heading" ? "#" + cleanHeading(item.text) : "";
    const isEmbed = line[from.ch - 1] === "!";
    let alias;
    if (item.type === "alias") alias = item.text;
    else if (item.type === "heading" && this.plugin.settings.headingAlias && !isEmbed) {
      alias = headingAlias(item.text) || undefined;
    }
    // Respects the vault's wikilink/Markdown and path format settings.
    const link = this.app.fileManager
      .generateMarkdownLink(item.file, context.file ? context.file.path : "", subpath, alias)
      .replace(/^!/, ""); // an embed's "!" is typed by the user

    editor.replaceRange(link, from, to);
    editor.setCursor({ line: from.line, ch: from.ch + link.length });
    this.close();
  }

  completeBeforeKey(key) {
    const context = this.context;
    const list = this.suggestions;
    const item = list && list.values && list.values[list.selectedItem];
    // [[# and [[## with nothing typed keep their built-in meaning.
    if (!context || !item || !context.query.trim()) return;
    if (item.type === "heading" && key !== "|") return;

    const source = context.file ? context.file.path : "";
    let text = this.app.metadataCache.fileToLinktext(item.file, source, true);
    if (item.type === "heading") text += "#" + cleanHeading(item.text);
    context.editor.replaceRange(text, context.start, context.end);
    context.editor.setCursor({ line: context.start.line, ch: context.start.ch + text.length });
    // Returning undefined lets the key itself be typed, which opens the built-in menu.
  }
}

class UnifiedLinkSuggestSettingTab extends obsidian.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    this.containerEl.empty();
    new obsidian.Setting(this.containerEl)
      .setName("Show only the heading in heading links")
      .setDesc(
        "On: inserts [[Note#Heading|Heading]], which reads as just the heading. " +
          "Off: inserts [[Note#Heading]], which shows the note name too. Existing links are not changed."
      )
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.headingAlias).onChange(async (value) => {
          this.plugin.settings.headingAlias = value;
          await this.plugin.saveData(this.plugin.settings);
        })
      );
  }
}

module.exports = class UnifiedLinkSuggestPlugin extends obsidian.Plugin {
  async onload() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    this.addSettingTab(new UnifiedLinkSuggestSettingTab(this.app, this));

    const suggest = new UnifiedLinkSuggest(this);
    this.registerEditorSuggest(suggest);
    // The first matching suggester wins, so move ours ahead of the built-in one.
    const manager = this.app.workspace.editorSuggest;
    const list = manager && manager.suggests;
    if (Array.isArray(list)) {
      const index = list.indexOf(suggest);
      if (index > 0) {
        list.splice(index, 1);
        list.unshift(suggest);
      }
    } else {
      new obsidian.Notice("Unified Link Suggest: this Obsidian version is not supported.");
    }
  }
};
