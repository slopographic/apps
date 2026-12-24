
## Assistant commands (`js/commands.js`, `js/ai-commands.js`)
The page now starts SlopCmd (`js/commands.js`); the assistant's `nodes.ai.*` commands load on demand. Each change goes through
`SlopNodesApp.edit` / `replace` (one undo step; a refused change leaves the graph as it was): `new_graph`, `build_graph`
(`nodes: [{ name, type, expr, inputs }]`), `add_node`, `connect`, `disconnect`, `set_node`, `delete_node` (destructive),
`save_project` (projects.js), `export_graph` (JSON, or CSV of the results, to Slop Drive and/or a download), `undo`.
Test: `tests/nodes/ai-commands.test.html`.

## Context menus (`js/app.js` menuFor, `js/view.js`)
SlopUI.menu, bound with SlopCtx (shared/ctxmenu.js): a right-click or a long press at the pointer, the Menu key or Shift+F10
for the focused node, and the node's ⋯ button. Arrows, submenus, Escape and the focus going back come from SlopUI. A node's
menu has Connect output to ▸ (the other nodes) and Disconnect input ▸, so wires can be made and taken off without a pointer.
Test: `tests/nodes/nodes.test.html`.
