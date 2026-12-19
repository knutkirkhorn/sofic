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
    $ sofic add --list
    $ sofic init bun
    $ sofic init bun --default
    $ sofic check C:\Users\knut\dev\sofic
    $ sofic check C:\Users\knut\dev
    $ sofic check --fix
    $ sofic check C:\Users\knut\dev --fix --default
```

`sofic init bun -d` and `sofic add prettier -d` in a Bun project generate `prettier.config.ts` and set `format:check` to `bun fmt --check`. Bun handles import sorting without installing Prettier or its plugin. Other package managers use `prettier.config.mjs` and the Prettier CLI.

## Ignoring directories

When checking a directory that contains multiple projects, add a `.soficignore` file to it to skip some of its subdirectories. Each line is the name of a subdirectory to ignore.

```gitignore
# Archived projects
old-website
forks/
```
