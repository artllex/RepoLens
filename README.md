# <img src="src/icon-128.png" width="48" height="48" alt="" align="absmiddle"> RepoLens

Turn a GitHub profile’s repository list into a tree of projects in Firefox. Start with the profile owner’s layout or let RepoLens group repositories by topic.

[Try the example profile](https://github.com/artllex?tab=repositories) · [Firefox 140+](https://github.com/artllex/RepoLens/releases/latest) · [MIT](LICENSE)

![RepoLens on the public artllex profile with Extensions → Firefox → Lens expanded](docs/profile.png)

## Set up your groups

1. Open a GitHub user’s **Repositories** tab and select **Groups**. Choose **List** to switch back.
2. Click the **folder with an arrow** on the right of a repository. Pick a group or enter a path like `Extensions/Firefox/Lens` to create nested groups.
3. Click **Move**. To undo, reopen the same menu and choose **Use default**.

Click a group’s **icon** to change it, or its **name** to expand it. Your changes stay in Firefox. GitHub repositories and topics stay untouched.

<details>
<summary>See the group picker</summary>

![The Move dialog with Lens selected under Extensions and Firefox](docs/groups.png)

</details>

## Share your layout

Clear the filters on your profile and click **Load more** until all pages are loaded. Open the **sliders** next to the repository count and select **Export JSON**. Review the public repository names and group paths, then save the file as `.repolens.json` in the root of your `username/username` repository on its default branch.

Visitors with RepoLens see your groups automatically. [Example file](https://github.com/artllex/artllex/blob/main/.repolens.json) · [Import, privacy and build instructions](docs/guide.md)

**artllex – Arkadiusz Pajda** · [GitHub](https://github.com/artllex) · [LinkedIn](https://www.linkedin.com/in/arkadiusz-pajda)
