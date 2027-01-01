import assert from "node:assert/strict";
import { normalizeMarkdownLineBreaks } from "../markdown";

function run() {
  // 1. Plain consecutive lines become Markdown hard breaks
  const plain = "Misture os ingredientes.\nDeixe descansar 30 min.\nModele os pães.";
  assert.equal(
    normalizeMarkdownLineBreaks(plain),
    "Misture os ingredientes.  \nDeixe descansar 30 min.  \nModele os pães."
  );

  // 2. Headings, lists, blockquotes, tables, and blank lines stay intact
  const structured = [
    "# Preparo",
    "Primeiro parágrafo.",
    "Segunda linha.",
    "",
    "- Item 1",
    "- Item 2",
    "1. Passo um",
    "2. Passo dois",
    "",
    "| Etapa | Tempo |",
    "| --- | --- |",
    "| Autólise | 40 min |",
    "",
    "> Dica do padeiro",
    "```text",
    "linha A",
    "linha B",
    "```",
  ].join("\n");

  const result = normalizeMarkdownLineBreaks(structured);
  assert.ok(result.includes("# Preparo\nPrimeiro parágrafo."));
  assert.ok(result.includes("Primeiro parágrafo.  \nSegunda linha."));
  assert.ok(result.includes("- Item 1\n- Item 2"));
  assert.ok(result.includes("1. Passo um\n2. Passo dois"));
  assert.ok(result.includes("| Etapa | Tempo |\n| --- | --- |\n| Autólise | 40 min |"));
  assert.ok(result.includes("```text\nlinha A\nlinha B\n```"));

  // 3. CRLF normalized and existing hard breaks not doubled
  assert.equal(
    normalizeMarkdownLineBreaks("A  \r\nB\\\r\nC\r\nD"),
    "A  \nB\\\nC  \nD"
  );

  console.log("markdown.test.ts: ALL PASSED");
}

run();
