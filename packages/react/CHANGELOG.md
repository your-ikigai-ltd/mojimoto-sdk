# @mojimoto/react

## 0.4.0

### Minor Changes

- 3397127: Edit a site from the site. `<MojimotoEdit>` in React and Next, `edit: true` in Nuxt, and an `editToken` option on the client for everything else. In Nuxt, a page drawn for somebody who is editing is sent with `Cache-Control: private, no-store`. `SliceZone` moves a section that changed places instead of drawing it again.

  `MojiImage` takes a media field as the API delivers it and draws it at its own width and height, or at the transform's size with the same shape. The `MojiMedia` type is now the object the API sends (`url`, `alt`, `width`, `height` and the rest) in place of a string.

  `mojimoto add-preview` says to point only section types at the preview route, as page types keep their real address.

### Patch Changes

- Updated dependencies [3397127]
  - @mojimoto/client@0.6.0

## 0.3.0

### Minor Changes

- 7aa814b: Support for blocks fields. `@mojimoto/client` exports `MojimotoBlock` (`{ id, type, data }`) and `MojimotoSlice`. `<SliceZone>` renders blocks as well as referenced entries: pass `BlockComponents` to type the block components. Existing slice zones are unchanged. The agent skill written by `mojimoto init` now uses the MCP server's real tool names, points agents at the `mojimoto://content-model` resource, and recommends blocks for page sections.

### Patch Changes

- Updated dependencies [7aa814b]
  - @mojimoto/client@0.5.0

## 0.2.1

### Patch Changes

- ef3ddf8: `MojiRichText`, `MojiLink` and the other render components now work in React Server Components. Loading the package no longer calls `createContext`, which React's server build doesn't have, so Next.js App Router pages stop failing with "createContext is not a function". On the server, components use their props; `MojimotoProvider` and the hooks still need a client component.

## 0.2.0

### Minor Changes

- 307f26d: Add a `table` rich-text block (`{ type: "table", rows: [{ cells: [{ text, spans, header? }] }] }`). `serialize` gains `table` / `tableRow` / `tableCell` serializer entries; `asHTML`, `asText`, and the React and Vue renderers render it out of the box (leading all-header rows become `<thead>`).

  `asHTML` now renders a `\n` inside a text run as `<br>`, matching the editor, which stores soft line breaks that way.

### Patch Changes

- Updated dependencies [72c1ccb]
- Updated dependencies [307f26d]
  - @mojimoto/client@0.4.0
  - @mojimoto/richtext@0.2.0
