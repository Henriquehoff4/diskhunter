# DiskHunter

[![CI](https://github.com/Henriquehoff4/diskhunter/actions/workflows/ci.yml/badge.svg)](https://github.com/Henriquehoff4/diskhunter/actions/workflows/ci.yml)

[Português](README.pt-BR.md)

A disk space analyzer for Windows 11. It shows where the space went, finds duplicates by comparing their content, and points out caches, forgotten installers and AI models. It also compares scans over time. Nothing is deleted without your confirmation.

The interface is in English and Brazilian Portuguese, and follows the language of Windows.

## Screenshots

![Disk overview, with the map and the recommended cleanup](docs/screenshots/en/overview.png)

![Treemap of the disk](docs/screenshots/en/disk-map.png)

![Cleanup screen, with the risk level of each item](docs/screenshots/en/cleanup.png)

Taken with sample data.

## Install

Download it from [Releases](https://github.com/Henriquehoff4/diskhunter/releases):

- `DiskHunter.Setup.1.1.0.exe`: installer.
- `DiskHunter-1.1.0-portatil.exe`: portable, nothing to install.

The executable is not code signed, so SmartScreen may warn you the first time. Choose "More info" and then "Run anyway".

## Build from source

You need Windows, Node.js 22 or newer and the .NET 10 SDK.

```
npm install
node node_modules/electron/install.js
dotnet build engine/DiskHunter.Engine -c Release
npm start
```

| Command | What it does |
| --- | --- |
| `npm run typecheck` | Checks the TypeScript types |
| `npm test` | Tests protection, deletion, treemap, reports and formatting |
| `npm run test:engine` | Engine tests, with small temporary files |
| `npm run test:e2e` | The real app, with temporary files and simulated data |
| `npm run perf:disk -- D:\ --sim` | Optional. Measures performance on a real disk. Never runs in the test suites |
| `npm run dist` | Builds the installer and the portable version into `release/` |

Tests that need millions of files use the engine's synthetic generator, which only exists with `DISKHUNTER_TEST=1` and creates no files on disk. The end-to-end test sends one tiny file to the real Recycle Bin to exercise that path. You can delete `e2e-diskhunter-pode-apagar.bin` from the Recycle Bin at any time.

## Architecture

- **Engine** (`engine/`): a separate .NET 10 process that exchanges NDJSON over stdin and stdout. It reads folders with `NtQueryDirectoryFile` on several threads, does not follow junctions or symbolic links, counts hard links once and never opens cloud-only files.
- **Main process** (`src/main`): the bridge to the engine, with a fixed list of allowed commands. It also handles deletion, previews and export.
- **Interface** (`src/renderer`): React with no access to Node. It only sends item identifiers, never paths to delete.

## How deletion is protected

1. The interface asks for a plan using identifiers. The main process checks each item against the protected areas (`src/shared/protected.ts`) and returns a single-use token.
2. You review the list and confirm. Permanent deletion also asks you to type EXCLUIR ("delete") and shows a native dialog. It is only offered for items the Recycle Bin refused.
3. Right before deleting, each item is checked again: real path, type, size and date. Duplicates are compared byte by byte with the copy that stays. If anything changed, the item is left alone.
4. Everything is recorded in `history.jsonl`, in the app's data folder.

## Known limitations

- Windows only. Network drives work, but the Recycle Bin may refuse items on them.
- Hard links that existed before the scan are only recognized on NTFS, where Windows reports the file identifier.
- Search and ranking show up to 20,000 results per query. Narrow the filters to see the rest.
- The growth comparison keeps folders of 1 MB or more, plus the first two levels.
- Each cleanup rule lists up to 500 items, the largest ones.
- A folder's date does not always reflect when its content was last used.
- The space only comes back once you empty the Recycle Bin.

## Contributing

Issues and pull requests are welcome, in English or Portuguese. Start with [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT. See [LICENSE](LICENSE).
