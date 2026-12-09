# @mojimoto/next

## 0.2.0

### Minor Changes

- 3397127: Edit a site from the site. `<MojimotoEdit>` in React and Next, `edit: true` in Nuxt, and an `editToken` option on the client for everything else. In Nuxt, a page drawn for somebody who is editing is sent with `Cache-Control: private, no-store`. `SliceZone` moves a section that changed places instead of drawing it again.

  `MojiImage` takes a media field as the API delivers it and draws it at its own width and height, or at the transform's size with the same shape. The `MojiMedia` type is now the object the API sends (`url`, `alt`, `width`, `height` and the rest) in place of a string.

  `mojimoto add-preview` says to point only section types at the preview route, as page types keep their real address.

### Patch Changes

- Updated dependencies [3397127]
  - @mojimoto/client@0.6.0
  - @mojimoto/react@0.4.0

## 0.1.4

### Patch Changes

- Updated dependencies [7aa814b]
  - @mojimoto/client@0.5.0
  - @mojimoto/react@0.3.0

## 0.1.3

### Patch Changes

- d9705e6: `@mojimoto/next/preview` no longer evaluates `@mojimoto/react` at module load, so `createPreviewHandler` / `createExitPreviewHandler` can be used in route handlers without a "createContext is not a function" build error. `createSlicePreviewPage` imports it on demand.
- Updated dependencies [ef3ddf8]
  - @mojimoto/react@0.2.1

## 0.1.2

### Patch Changes

- Updated dependencies [72c1ccb]
- Updated dependencies [307f26d]
  - @mojimoto/client@0.4.0
  - @mojimoto/react@0.2.0
