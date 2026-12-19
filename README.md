# sofic

> Check the source files in directories

Sofic: **So**urce **fi**le **c**hecker.

## Installation

```sh
npm install --global sofic
```

## Development

```sh
bun cli.ts check
```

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
    $ sofic init next
    $ sofic add prettier next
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

## Next.js

Run `sofic init next` to start a project from [next-template](https://github.com/knutkirkhorn/next-template). Create Next App prompts for the project name and sets up the template using its documented command.

```sh
bunx create-next-app@latest -e https://github.com/knutkirkhorn/next-template/tree/main
```

For an existing Next.js project, `sofic add eslint next` adds Core Web Vitals and TypeScript rules. `sofic add prettier next` adds the template's import order and Tailwind class sorting. A saved config named `next` takes precedence for that tool.
