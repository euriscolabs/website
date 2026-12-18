# Eurisco Labs website

The Astro site behind [euriscolabs.com](https://euriscolabs.com). A push to `main` deploys it to GitHub Pages.

## Commands

Node 22.12 or newer.

| Command | Action |
|---|---|
| `npm install` | install dependencies |
| `npm run dev` | collect the project pages, then start the dev server at `localhost:4321` |
| `npm run dev:local` | the same, with the `site/` folders of project checkouts next to this folder |
| `npm run build` | collect the project pages, build to `dist/`, check every internal link |
| `npm run collect` | collect the project pages again while the dev server runs |
| `npm run collect:local` | the same, checkouts next to this folder first |
| `npm run preview` | serve the built site |

## Content

- Pages are the markdown files under `src/pages/`. A folder is a URL segment.
- Every top-level folder is a category. Its `index.md` lists the projects of the category by hand.
- `src/pages/projects/<slug>/index.md` is a project. It shows on `/projects`, on the map and, with `featured: true`, on the home page.
- Frontmatter the site reads: `title`, `description`, `status` (Idea, Planning, Design, In Progress), `category`, `tags`, `depends`, `featured`, `order`.

## Projects in their own repos

Ideas are written in this repo. A project that is being built gets its own repo, and the site collects its pages from there.

- A repo is collected when it belongs to `euriscolabs` and has the topic `euriscolabs-site`. The topic publishes: everything in the repo's `site/` folder goes online.
- `site/` becomes `/projects/<repo>/`. `site/index.md` is the project page, sub-folders are sub-pages. Pages need the line `layout: /src/layouts/PageLayout.astro` in their frontmatter.
- [scripts/collect-projects.mjs](scripts/collect-projects.mjs) copies the folders to `src/pages/projects/<repo>/` before the dev server starts and before every build. Astro only builds pages that sit in `src/pages/`.
- The copies are generated and git-ignored. Edit the pages in the project repo. The map editor refuses to change them.
- The copies are in `src/pages/projects/` only while the dev server or a build runs. [scripts/run-astro.mjs](scripts/run-astro.mjs) moves them to `node_modules/.cache/project-pages/` when Astro stops. At any other time, the folders in `src/pages/projects/` are the projects written in this repo.
- A dev server that is killed, not stopped with Ctrl+C, leaves the copies behind. The next `npm run dev` or `npm run build` puts them away when it ends. So does `node scripts/collect-projects.mjs --put-away`.
- A project lives in one place: a folder in this repo with the name of a tagged repo stops the build.
- List a new project on its category page by hand, like any other project. Take its line out again when the repo loses the topic.

### Preview before pushing

`npm run dev:local` takes `site/` from `../<repo>/` when that checkout exists, uncommitted edits included. Run `npm run collect:local` again to refresh the pages while the dev server runs.

### Access to private repos

- On your machine the collector uses the GitHub CLI login (`gh auth login`).
- The deploy reads the repository secret `PROJECT_REPOS_TOKEN`: a fine-grained personal access token with read access to "Contents" of the project repos. A project repo the token cannot read is not collected.
- Without the secret, only public project repos are collected.
- When no project repo is visible, or a tagged repo has no `site/index.md`, the deploy fails and the published site stays as it is.

### When project pages go online

A push to a project repo does not deploy the site. The site rebuilds every night at 03:17 UTC, or at once with:

```sh
gh workflow run deploy.yml --repo euriscolabs/website
```
