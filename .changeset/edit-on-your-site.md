---
'@mojimoto/client': minor
'@mojimoto/react': minor
'@mojimoto/next': minor
'@mojimoto/vue': minor
'@mojimoto/nuxt': minor
'@mojimoto/cli': patch
---

Edit a site from the site. `<MojimotoEdit>` in React and Next, `edit: true` in Nuxt, and an `editToken` option on the client for everything else. In Nuxt, a page drawn for somebody who is editing is sent with `Cache-Control: private, no-store`. `SliceZone` moves a section that changed places instead of drawing it again.

`MojiImage` takes a media field as the API delivers it and draws it at its own width and height, or at the transform's size with the same shape. The `MojiMedia` type is now the object the API sends (`url`, `alt`, `width`, `height` and the rest) in place of a string.

`mojimoto add-preview` says to point only section types at the preview route, as page types keep their real address.
