# sofic

> Check the source files in directories

Sofic: **So**urce **fi**le **c**hecker.

## Installation

```sh
npm install --global sofic
```

Alternatively, download the standalone executable for your platform from
[GitHub Releases](https://github.com/knutkirkhorn/sofic/releases). Rename it to
`sofic` (`sofic.exe` on Windows) and put it on your PATH. On Linux and macOS,
run `chmod +x sofic` first. Checking repositories requires neither Node.js nor
Bun. Commands that install dependencies still need your package manager.

## Development

```sh
bun cli.ts check
```

Run `bun install` and `bun run build:aot` with Bun 1.5.0 to build
`bin/sofic` for the current platform using Bun's experimental AOT compiler.
The executable embeds the default snippets and allows loading code from disk
for custom Prettier configs. Only use configs you trust.

## Usage

```
$ sofic --help

  Usage
    $ sofic
    $ sofic add <tool> [config]
    $ sofic check <path>
    $ sofic init <tool>

  Options
    --default, -d  Use the default config instead of prompting (add/init/check --fix)
    --fix          Add missing configs found by check

  Examples
    $ sofic
    $ sofic add eslint
    $ sofic add eslint next
    $ sofic add eslint --default
    $ sofic add github-actions
    $ sofic add --list
    $ sofic init bun
    $ sofic init bun --default
    $ sofic init next
    $ sofic add prettier next
    $ sofic check C:\Users\knut\dev\sofic
    $ sofic check C:\Users\knut\dev
    $ sofic check --fix
    $ sofic check C:\Users\knut\dev --fix --default
```

When you run `sofic init bun` in a subdirectory of a Git repository, Sofic sets up the project and skips staging and committing files. Outside a repository, Sofic initializes Git and creates the first commit.

`sofic init bun` records the installed Bun version in `packageManager` unless one is already set. The default ESLint config applies the recommended TypeScript rules to `.ts`, `.tsx`, `.mts` and `.cts` files.

`sofic init bun -d` and `sofic add prettier -d` in a Bun project generate `prettier.config.ts` and set `format:check` to `bun fmt --check`. Bun handles import sorting without installing Prettier or its plugin. Other package managers use the Prettier CLI with `prettier.config.ts`. For explicit CommonJS projects or Node.js runtimes without native TypeScript support, Sofic writes `prettier.config.mjs` instead.

## GitHub Actions

Run `sofic add github-actions` in a Bun project to create `.github/workflows/main.yml`. This standalone command leaves existing workflows in place and fails if the file already exists.

The workflow runs `bun ci` and `bun fmt --check`. It includes linting when a lint script exists, type checking when there is a `tsconfig.json`, and Next.js route type generation before type checking in Next.js projects. It runs the project's test script or falls back to `bun test` when it finds test files.

## Ignoring directories

When checking a directory that contains multiple projects, add a `.soficignore` file to it to skip some of its subdirectories. Each line is the name of a subdirectory to ignore.

```gitignore
# Archived projects
old-website
forks/
```

## Next.js

Run `sofic init next` to start a project from [next-template](https://github.com/knutkirkhorn/next-template). Create Next App prompts for the project name and sets up the template using its documented command.

```sh
bunx create-next-app@latest -e https://github.com/knutkirkhorn/next-template/tree/main
```

For an existing Next.js project, `sofic add eslint next` adds Core Web Vitals and TypeScript rules. `sofic add prettier next` adds the template's import order and Tailwind class sorting. A saved config named `next` takes precedence for that tool.
