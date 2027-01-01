# RepoLens guide

[Back to RepoLens](../README.md)

## Local settings

Use the folder with an arrow next to a repository to open **Move**. Choose **Catalog** for suggested groups or **In use** for groups already on the page. A slash separates levels, up to four deep. Click the group icon, pick a symbol and choose **Save**.

To try a layout without publishing it, open the sliders beside the repository count, choose **Import JSON**, select a file and click **Apply**. To undo, select **Remove import** and **Apply**. Manual moves take priority over imports.

![Profile settings, including Import JSON and Export JSON](settings.png)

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

RepoLens stores group assignments, icons, imports and view preferences in your Firefox profile. It does not upload those settings or send analytics.

When you open a GitHub user’s Repositories tab, RepoLens requests the public .repolens.json layout from raw.githubusercontent.com. The URL includes the profile name you are viewing. This request omits cookies and the referrer. In Groups view, RepoLens requests additional repository pages from github.com using your current GitHub session and active filters. These requests go directly to GitHub. RepoLens has no separate server.

Exporting a layout creates a local file containing public repository names, group paths and styles. You decide whether to share it.

Private windows are disabled for this release.

## Build and test

Use Firefox 140 or newer and Python 3.10 or newer. Run `python build.py` from the repository root. In Firefox open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on** and select `dist/RepoLens-generic.xpi`. Reload a GitHub user's Repositories tab.

The build packages the files in `src/` directly, without transpilation or a network connection. The bundled Lucide icon data can optionally be regenerated with `python import_icons.py`. See the [Lucide license](../src/Lucide-LICENSE.txt).

Run `node --test tests/*.test.js` with Node.js 22+ for unit tests. Run `python -B tests/pages.py` to simulate pagination and rate limiting. The Firefox integration tests use a temporary profile. Set FIREFOX_BIN if Firefox is outside the default Windows location. The public profile and transfer tests require network access.
