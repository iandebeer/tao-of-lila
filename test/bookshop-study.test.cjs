const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const journey = path.join(__dirname, '../app/public/journey');

function study(search = '') {
  const button = dataset => ({
    dataset, attributes: {}, handlers: {},
    setAttribute(key, value) { this.attributes[key] = value; },
    addEventListener(key, fn) { this.handlers[key] = fn; },
    click() { this.handlers.click(); }
  });
  const states = ['before', 'after'].map(state => button({state}));
  const leaves = ['tile', 'notes'].map(leaf => button({leaf}));
  const nodes = {
    '#study': {}, '#prompt': {}, '.book': {dataset: {}},
    '#reading': {hidden: true}, '#annotation': {value: ''}
  };
  const context = vm.createContext({
    location: {protocol: 'file:', pathname: '/bookshop-study.html', search},
    URLSearchParams,
    document: {
      querySelector: selector => nodes[selector],
      querySelectorAll: selector => selector.includes('data-state') ? states : leaves
    }
  });
  for (const file of ['bookshop-prompt.js', 'bookshop-study.js']) {
    vm.runInContext(fs.readFileSync(path.join(journey, file), 'utf8'), context);
  }
  return {states, leaves, nodes};
}

test('the study switches pages without changing the optional note', () => {
  const {states, leaves, nodes} = study();
  assert.equal(nodes['#prompt'].textContent, '“I am”,\nbefore I become,\nwhat I was.');
  assert.equal(nodes['#reading'].hidden, true);
  nodes['#annotation'].value = 'A private note';
  states[1].click();
  assert.equal(nodes['#reading'].hidden, false);
  assert.equal(nodes['.book'].dataset.leaf, 'notes');
  leaves[0].click();
  states[0].click();
  assert.equal(nodes['#reading'].hidden, true);
  assert.equal(nodes['#annotation'].value, 'A private note');
});

test('the review can open directly on the reading leaf', () => {
  const {nodes} = study('?state=after&leaf=notes');
  assert.equal(nodes['#reading'].hidden, false);
  assert.equal(nodes['.book'].dataset.leaf, 'notes');
});
