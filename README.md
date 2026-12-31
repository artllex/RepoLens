# <img src="src/icon-128.png" width="48" height="48" alt="" align="absmiddle"> RepoLens

Browse a GitHub user's repositories as a collapsible tree in Firefox. Switch between **Groups** and GitHub's original **List** without leaving the profile.

![RepoLens showing nested Firefox extension groups on a public GitHub profile](docs/profile.png)

## Explore and organize

- Group repositories by GitHub topics or use a profile owner's published layout.
- Move a repository into a custom group up to four levels deep. Pick icons from the searchable Lucide catalog.
- Keep your own choices across visits. Use **Use default** to restore automatic grouping.
- Load up to ten pages at a time. Stop and resume large lists with **Load more**.

## Share a layout

Open the sliders button on the Repositories tab. **Export JSON** requires an unfiltered, fully loaded list. It includes only repositories explicitly marked public and their group paths. Check the names before sharing. Publish the file as `.repolens.json` in the root of your GitHub profile repository (`username/username`) on its default branch.

```json
{
  "version": 1,
  "owner": "example",
  "groups": {
    "Extensions/Firefox": {
      "icon": "globe",
      "color": "green",
      "repositories": ["ExampleExtension"]
    }
  }
}
```

[Live example](https://github.com/artllex/artllex/blob/main/.repolens.json) · [Try it on GitHub](https://github.com/artllex?tab=repositories)

Manual moves take precedence over local imports, followed by published assignments, archived status, topics and Other. Use **Remove import** to return to the owner's layout. Imports are limited to 512 KiB and 1,000 groups. Each repository can appear only once.

## Privacy

Settings stay in Firefox local extension storage. RepoLens reads the GitHub repository list and requests additional pages using your existing GitHub session. For profiles with a repository list it requests the public layout from raw.githubusercontent.com using the profile login, without cookies or a referrer. No analytics, account tokens or separate backend are required. RepoLens never changes GitHub repositories or uploads settings.

## Build and test

Use Firefox 140 or newer and Python 3.10 or newer. Run `python build.py` from the repository root. In Firefox open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on** and select `dist/RepoLens-generic.xpi`. Reload a GitHub user's Repositories tab.

The build packages the files in `src/` directly, without transpilation or a network connection. The bundled Lucide icon data can optionally be regenerated with `python import_icons.py`. See the [Lucide license](src/Lucide-LICENSE.txt).

Run `node --test tests/*.test.js` with Node.js 22+ for unit tests. Run `python -B tests/pages.py` to simulate pagination and rate limiting. The Firefox integration tests use a temporary profile. Set FIREFOX_BIN if Firefox is outside the default Windows location. The public profile and transfer tests require network access.
