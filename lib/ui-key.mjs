// Search targets a window by handle, by title, or across all visible windows.
export function uiKey(tool, args) {
  const { hwnd, title, elementId } = args ?? {};
  if (tool === "find") {
    if (Number.isInteger(hwnd) && hwnd > 0) return `find|hwnd:${hwnd}`;
    const name = String(title ?? "").trim().toLowerCase();
    return name ? `find|title:${name}` : "find|*";
  }

  const target = hwnd || title || elementId || "";
  return `${tool}|${String(target).trim().toLowerCase() || "*"}`;
}
