# Contributing to DiskHunter

Thanks for your interest. Issues and pull requests can be in English or Portuguese. *Pode escrever em português.*

## Where to start

- Issues labeled [`good first issue`](https://github.com/Henriquehoff4/diskhunter/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) are small and say which files to touch.
- For anything large, open an issue first so we can agree on the approach before you spend time on it.

## Setting up

You need Windows 10 or 11, Node.js 22 or newer and the .NET 10 SDK.

```
git clone https://github.com/Henriquehoff4/diskhunter
cd diskhunter
npm install
node node_modules/electron/install.js
dotnet build engine/DiskHunter.Engine -c Release
npm start
```

If you only change the TypeScript code in `src/shared`, any operating system will do: `npm ci --ignore-scripts`, `npm run typecheck` and `npm test` do not need Windows, Electron or .NET.

## Before you open a pull request

Run what matches your change:

| You changed | Run |
| --- | --- |
| `src/` | `npm run typecheck` and `npm test` |
| `engine/` | `npm run test:engine` |
| The interface, IPC or deletion | `npm run test:e2e` |

GitHub runs the first two for every pull request. The end-to-end tests only run on your machine.

A few things that make a review quick:

- One subject per pull request.
- A bug fix comes with a test that fails without it.
- Interface changes come with a before and after screenshot.
- Say how you tested it.

If you used an AI tool, that is fine, as long as you read the code, tested it and can explain it.

## Text on screen

It needs both languages. In TypeScript, write `t('English text')` and add the Portuguese to `src/shared/pt-BR.ts`; `npm run typecheck` fails if it is missing. In the engine, write `Lang.Pick("English", "Português")`. If you do not speak Portuguese, write the English and say so in the pull request.

## Deletion rules

This app deletes files, so changes here are reviewed more slowly. These rules do not bend:

- The interface sends identifiers, never paths. The main process decides what each one means.
- Every item is checked against `src/shared/protected.ts` when the plan is made, and again right before deleting.
- The Recycle Bin comes first. Permanent deletion is only offered for what the Recycle Bin refused, with its own confirmation.
- When in doubt, the item stays.

A change to deletion or to the protected areas needs tests for the case it allows and for the case it still blocks.

## Reporting a security problem

A way to make DiskHunter delete something it should protect counts as a security problem. Please do not open a public issue. Use [private vulnerability reporting](https://github.com/Henriquehoff4/diskhunter/security/advisories/new).

## License

By contributing, you agree that your work is released under the [MIT License](LICENSE).
