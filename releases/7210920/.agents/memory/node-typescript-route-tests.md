---
name: Node TypeScript route tests
description: Native Node ESM test imports may not resolve extensionless TypeScript imports used in workspace source.
---

For HTTP-level tests of API routes that import workspace modules with extensionless TypeScript specifiers, bundle the route entry with esbuild in the test setup before importing it. Keep the temporary bundle in a disposable test directory and remove it after the tests.

**Why:** Node's built-in TypeScript support does not resolve extensionless imports the same way the project's bundler does.

**How to apply:** Prefer this only for route tests that need the actual Express handlers; pure logic tests can continue importing the TypeScript module directly when its import graph resolves natively.
