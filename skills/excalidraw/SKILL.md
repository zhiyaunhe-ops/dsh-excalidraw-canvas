---
name: excalidraw
description: Draw, edit, lay out, and export Excalidraw diagrams on the local Excalidraw canvas workspace (http://127.0.0.1:9112) on demand via a lightweight CLI without keeping 26 MCP tools loaded. Use when the user asks to create or modify an Excalidraw diagram, architecture sketch, flowchart, or whiteboard.
---

# Excalidraw Canvas (On-Demand CLI)

Operate the local `dsh-excalidraw-canvas` service (`CANVAS_WORKSPACE_URL`, default `http://127.0.0.1:9112`) via:

```powershell
node D:/DS_workspace/dsh-excalidraw-canvas/app/canvas-cli.mjs <command>
```

## Workflow

1. **Discover tools & schemas only when needed**:
   ```powershell
   node D:/DS_workspace/dsh-excalidraw-canvas/app/canvas-cli.mjs list
   node D:/DS_workspace/dsh-excalidraw-canvas/app/canvas-cli.mjs schema create_from_mermaid batch_create_elements read_diagram_guide
   ```
2. **Keep one `--session <id>` per diagram** so subsequent calls edit the same automatically saved canvas:
   ```powershell
   node D:/DS_workspace/dsh-excalidraw-canvas/app/canvas-cli.mjs call create_from_mermaid --session my-arch-1 --file args.json
   ```
   - On Windows PowerShell, prefer `--file <utf8.json>` (written with your file tool) for non-ASCII labels, multi-line Mermaid strings, or `batch_create_elements` payloads so shell quoting cannot corrupt JSON.
   - To save screenshots/exports (`get_canvas_screenshot`, `export_to_image`), pass `--save-image <abs-path.png>`.
3. **Return the canvas URL** printed in the JSON result (`url` and `canvas_id`) to the user.

## High-frequency commands

- `read_diagram_guide`: read best practices before complex multi-box diagrams.
- `create_from_mermaid`: fastest way to generate flowcharts / sequence / architecture drafts.
- `batch_create_elements` / `update_element` / `align_elements` / `distribute_elements` / `set_viewport`: refine layout.
- `describe_scene` / `get_canvas_screenshot` / `export_to_image` / `export_to_excalidraw_url`: inspect and export.
