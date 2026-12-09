#!/usr/bin/env node
// Usage: node validate.mjs <path/to/product-map.json>
import { loadJson, validate, printList } from './lib.mjs';

const path = process.argv[2];
if (!path) {
  console.error('Usage: node validate.mjs <path/to/product-map.json>');
  process.exit(2);
}
const { errors, warnings } = validate(loadJson(path));
printList('Errors', errors);
printList('Warnings', warnings);
console.log(errors.length ? '\nInvalid: fix the errors above.' : '\nValid.');
process.exit(errors.length ? 1 : 0);
