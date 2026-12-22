// DOM falso e pequeno, montado a partir do index.html real (o projeto não usa jsdom).
import { readFileSync } from 'node:fs';
import { UI } from '../src/ui.js';

export const PROFILE_KEY = 'arena97_profile_v1';
export const readIndexHtml = () => readFileSync(new URL('../index.html', import.meta.url), 'utf8');

const VOID_TAGS = new Set(['meta', 'link', 'img', 'input', 'br', 'hr', 'source']);
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ' };
const decode = (text) => text.replace(/&(amp|lt|gt|quot|nbsp);/g, (_, name) => ENTITIES[name]);
const stub = (values = {}) => new Proxy(values, { get: (target, key) => (key in target ? target[key] : () => {}) });

const canvasContext = () => stub({
  createRadialGradient: () => stub(), createLinearGradient: () => stub(), measureText: () => ({ width: 0 }),
  getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
});

const createStyle = () => ({ setProperty(name, value) { this[name] = value; }, removeProperty(name) { delete this[name]; } });

class FakeElement {
  constructor(tag, attributes = {}, document = null) {
    Object.assign(this, { tagName: tag.toUpperCase(), ownerDocument: document, parentElement: null,
      childNodes: [], style: createStyle(), _listeners: {}, _attributes: new Map(Object.entries(attributes)) });
    this._checked = this.hasAttribute('checked');
    this._value = attributes.value;
  }

  // Atributos
  getAttribute(name) { return this._attributes.get(name) ?? null; }
  setAttribute(name, value) { this._attributes.set(name, String(value)); }
  removeAttribute(name) { this._attributes.delete(name); }
  hasAttribute(name) { return this._attributes.has(name); }
  toggleAttribute(name, on = !this.hasAttribute(name)) { if (on) this.setAttribute(name, ''); else this.removeAttribute(name); return on; }

  get id() { return this.getAttribute('id') ?? ''; }
  get type() { return this.getAttribute('type') ?? ''; }
  set type(value) { this.setAttribute('type', value); }
  get name() { return this.getAttribute('name') ?? ''; }
  get className() { return this.getAttribute('class') ?? ''; }
  set className(value) { this.setAttribute('class', value); }
  get hidden() { return this.hasAttribute('hidden'); }
  set hidden(value) { this.toggleAttribute('hidden', Boolean(value)); }
  get disabled() { return this.hasAttribute('disabled'); }
  set disabled(value) { this.toggleAttribute('disabled', Boolean(value)); }
  get ariaSelected() { return this.getAttribute('aria-selected'); }
  set ariaSelected(value) { this.setAttribute('aria-selected', value); }
  get tabIndex() { return Number(this.getAttribute('tabindex') ?? 0); }
  set tabIndex(value) { this.setAttribute('tabindex', value); }
  get value() { return this._value ?? ''; }
  set value(value) { this._value = String(value); }
  get checked() { return this._checked; }
  set checked(value) {
    this._checked = Boolean(value);
    if (!value || this.type !== 'radio') return;
    for (const other of this.ownerDocument.querySelectorAll(`input[name="${this.name}"]`)) {
      if (other !== this) other._checked = false;
    }
  }

  get classList() {
    const read = () => new Set(this.className.split(/\s+/).filter(Boolean));
    const write = (set) => { this.className = [...set].join(' '); };
    return {
      contains: (name) => read().has(name),
      add: (...names) => { const set = read(); names.forEach((n) => set.add(n)); write(set); },
      remove: (...names) => { const set = read(); names.forEach((n) => set.delete(n)); write(set); },
      toggle: (name, on = !read().has(name)) => { const set = read(); if (on) set.add(name); else set.delete(name); write(set); return on; },
    };
  }

  get dataset() {
    const attribute = (key) => `data-${String(key).replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
    return new Proxy({}, {
      get: (_, key) => this.getAttribute(attribute(key)) ?? undefined,
      set: (_, key, value) => { this.setAttribute(attribute(key), value); return true; },
    });
  }

  // Árvore
  get children() { return this.childNodes.filter((node) => node instanceof FakeElement); }
  get parentNode() { return this.parentElement; }
  get textContent() { return this.childNodes.map((n) => (n instanceof FakeElement ? n.textContent : n)).join(''); }
  set textContent(value) { this.childNodes = [String(value ?? '')]; }
  get innerHTML() { return this.textContent; }
  set innerHTML(html) { this.childNodes = []; if (html) parseInto(this, String(html), this.ownerDocument); }
  appendChild(node) { if (node instanceof FakeElement) { node.remove(); node.parentElement = this; } this.childNodes.push(node); return node; }
  append(...nodes) { nodes.forEach((node) => this.appendChild(node)); }
  replaceChildren(...nodes) { this.childNodes = []; this.append(...nodes); }
  remove() {
    if (!this.parentElement) return;
    this.parentElement.childNodes = this.parentElement.childNodes.filter((node) => node !== this);
    this.parentElement = null;
  }
  contains(node) { return node === this || this.children.some((child) => child.contains(node)); }
  matches(selector) { return selector.split(',').some((part) => matchesChain(this, part.trim().split(/\s*>\s*|\s+(?![^[]*\])/))); }
  closest(selector) { return this.matches(selector) ? this : this.parentElement?.closest(selector) ?? null; }
  querySelectorAll(selector) {
    return this.children.flatMap((child) => [...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector)]);
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }

  // Eventos
  addEventListener(type, listener) { (this._listeners[type] ??= []).push(listener); }
  removeEventListener(type, listener) { this._listeners[type] = (this._listeners[type] ?? []).filter((l) => l !== listener); }
  dispatch(type, extra = {}) {
    let stopped = false;
    const event = { type, target: this, preventDefault() {}, stopPropagation() { stopped = true; }, ...extra };
    for (let node = this; node && !stopped; node = node.parentElement) {
      event.currentTarget = node;
      for (const listener of node._listeners[type] ?? []) listener.call(node, event);
      node[`on${type}`]?.(event);
    }
  }
  click() {
    if (this.disabled) return;
    const changes = this.type === 'radio' && !this.checked;
    if (changes) this.checked = true;
    this.dispatch('click');
    if (changes) { this.dispatch('input'); this.dispatch('change'); }
    if (this.tagName === 'LABEL') this.querySelector('input')?.click();
  }
  focus() { this.ownerDocument.activeElement = this; this.dispatch('focus'); }
  getContext() { return canvasContext(); }
  toDataURL() { return 'data:,'; }
  scrollIntoView() {}
  setPointerCapture() {}
}

function matchesCompound(element, compound) {
  const parts = compound.match(/\[[^\]]*\]|[#.:]?[\w-]+/g) ?? [];
  return parts.every((part) => {
    if (part.startsWith('#')) return element.id === part.slice(1);
    if (part.startsWith('.')) return element.classList.contains(part.slice(1));
    if (part === ':checked') return element.checked;
    if (part.startsWith('[')) {
      const [, name, value] = part.match(/^\[([\w-]+)(?:=["']?([^"'\]]*)["']?)?\]$/);
      return value === undefined ? element.hasAttribute(name) : element.getAttribute(name) === value;
    }
    return element.tagName === part.toUpperCase();
  });
}

function matchesChain(element, chain) {
  if (!matchesCompound(element, chain.at(-1))) return false;
  if (chain.length === 1) return true;
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (matchesChain(node, chain.slice(0, -1))) return true;
  }
  return false;
}

function parseInto(root, html, document) {
  const tokens = /<!--[\s\S]*?-->|<![^>]*>|<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|([^<]+)/g;
  const stack = [root];
  for (const [, closing, tag, rawAttributes, text] of html.matchAll(tokens)) {
    if (text) { stack.at(-1).childNodes.push(decode(text)); continue; }
    if (!tag) continue;
    if (closing) { if (stack.length > 1) stack.pop(); continue; }
    const attributes = {};
    for (const [, name, double, single] of rawAttributes.matchAll(/([^\s=/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g)) {
      attributes[name] = decode(double ?? single ?? '');
    }
    const element = new FakeElement(tag, attributes, document);
    stack.at(-1).appendChild(element);
    if (!VOID_TAGS.has(tag) && !rawAttributes.endsWith('/')) stack.push(element);
  }
}

export function createFakeDocument(html) {
  const document = new FakeElement('#document');
  document.ownerDocument = document;
  Object.assign(document, {
    activeElement: null, pointerLockElement: null, exitPointerLock() {},
    createElement: (tag) => new FakeElement(tag, {}, document),
    createTextNode: (text) => String(text),
    createDocumentFragment: () => new FakeElement('fragment', {}, document),
    getElementById: (id) => document.querySelector(`#${id}`),
  });
  parseInto(document, html, document);
  return document;
}

export function isVisible(element) {
  for (let node = element; node; node = node.parentElement) {
    if (node.hidden || node.classList.contains('hidden')) return false;
    if (node.style.display === 'none' || node.style.visibility === 'hidden') return false;
  }
  return true;
}

export function installGlobals(t, values) {
  const previous = Object.keys(values).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  for (const [key, value] of Object.entries(values)) {
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  t.after(() => {
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
}

export function createStorage(profile) {
  const items = new Map(profile ? [[PROFILE_KEY, JSON.stringify(profile)]] : []);
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)) };
}

// UI real sobre o index.html real, como ao abrir a página.
export function mountMenu(t, { profile, storage = createStorage(profile) } = {}) {
  const document = createFakeDocument(readIndexHtml());
  installGlobals(t, {
    document, localStorage: storage,
    window: { location: { search: '' }, addEventListener() {}, innerWidth: 1280, innerHeight: 720 },
  });
  const ui = new UI();
  const calls = { create: [], join: [], testRange: [] };
  ui.bindCallbacks({
    onCreateRoom: (options) => calls.create.push(options),
    onJoinRoom: (options) => calls.join.push(options),
    onStartTestRange: (options) => calls.testRange.push(options),
  });
  const $ = (selector) => {
    const found = document.querySelector(selector);
    if (!found) throw new Error(`sem elemento ${selector} no menu`);
    return found;
  };
  return {
    ui, document, storage, calls, $,
    tab: (id) => $(`[data-menu-step="${id}"]`),
    panel: (id) => $(`[data-menu-panel="${id}"]`),
    summary: (id) => $(`[data-step-summary="${id}"]`).textContent,
    room: (mode) => $(`input[name="room-mode"][value="${mode}"]`).click(),
    objective: (value) => $(`input[name="match-objective"][value="${value}"]`),
  };
}
