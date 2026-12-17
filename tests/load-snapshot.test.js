const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");

const bridge = readFileSync(join(__dirname, "../src/builder-bridge.js"), "utf8");
const content = readFileSync(join(__dirname, "../src/content.js"), "utf8");

function setup(store) {
  const document = new EventTarget();
  const elements = new Map();
  class Element extends EventTarget {
    constructor() {
      super();
      this.style = {};
      this.files = [];
      this.textContent = "";
    }
    setAttribute() {}
    append() {}
  }
  const root = {
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, new Element());
      return elements.get(selector);
    },
  };
  document.getElementById = () => null;
  document.createElement = () => Object.assign(new Element(), { attachShadow: () => root });
  document.documentElement = new Element();
  const shared = { document, CustomEvent, Error, JSON, String };
  vm.runInNewContext(bridge, { ...shared, window: { useTemplateStore: store } });
  const window = { setTimeout, clearTimeout };
  vm.runInNewContext(content, {
    ...shared,
    window,
    crypto: { randomUUID: () => "test-request" },
  });
  return {
    element: (selector) => root.querySelector(selector),
    async load(value) {
      root.querySelector("#snapshot-file").files = value === undefined ? [] : [{ text: async () => value }];
      root.querySelector(".snapshot-load").dispatchEvent(new Event("click"));
      await new Promise((resolve) => setImmediate(resolve));
    },
  };
}

test("loads a snapshot's template as a JSON string into the current builder", async () => {
  let received;
  const ui = setup({ async setTemplate(value) { received = value; } });
  const template = { elements: [], layout: [], name: "Example" };
  await ui.load(JSON.stringify({ template, diagnostic: true }));
  assert.deepEqual(JSON.parse(received), template);
  assert.equal(ui.element(".snapshot-success").textContent, "Template loaded into the form builder.");
  assert.equal(ui.element(".snapshot-load").disabled, false);
});

test("loads a regular exported form template without losing its fields", async () => {
  let received;
  const ui = setup({ async setTemplate(value) { received = value; } });
  const template = {
    groups: {
      start: { name: "Start", elements: [], nextAction: "review" },
      review: { name: "Review", elements: [], nextAction: "end" },
      end: { name: "End", elements: [] },
    },
    layout: [],
    titleEn: "My test form",
    titleFr: "",
    elements: [],
    confirmation: { descriptionEn: "", descriptionFr: "" },
    groupsLayout: [],
    schemaVersion: 2,
    lastGeneratedElementId: 0,
  };
  await ui.load(JSON.stringify(template));
  assert.deepEqual(JSON.parse(received), template);
  assert.equal(ui.element(".snapshot-success").textContent, "Template loaded into the form builder.");
});

test("accepts a template directly and surfaces store failures", async () => {
  let received;
  const ui = setup({ async setTemplate(value) { received = value; throw new Error("Store failed"); } });
  const template = { elements: [], layout: [] };
  await ui.load(JSON.stringify(template));
  assert.deepEqual(JSON.parse(received), template);
  assert.equal(ui.element(".snapshot-error").textContent, "Could not load file: Store failed");
  assert.equal(ui.element(".snapshot-load").disabled, false);
});

test("reports a missing development store and rejects invalid input", async () => {
  const ui = setup(undefined);
  await ui.load(JSON.stringify({ elements: [], layout: [] }));
  assert.match(ui.element(".snapshot-error").textContent, /development template store enabled/);
  await ui.load(JSON.stringify({ elements: [] }));
  assert.match(ui.element(".snapshot-error").textContent, /elements and layout arrays/);
  await ui.load();
  assert.equal(ui.element(".snapshot-error").textContent, "Choose a JSON file first.");
});
