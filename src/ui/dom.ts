/**
 * Builds an element. Children are added as text nodes, never parsed as HTML,
 * so names typed by users can never become markup.
 */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, string> = {},
  ...children: (string | Node)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value
    else node.setAttribute(key, value)
  }
  node.append(...children)
  return node
}

export function clear(node: Element): void {
  node.replaceChildren()
}

/** Copies text to the clipboard. Returns false if the browser refuses. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
