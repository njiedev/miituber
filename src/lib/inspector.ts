/** The expanded inspector and the compact rail share the same buttons. */
export function wireInspector(root: HTMLElement, onOpen: (name: string) => void) {
  const items = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-menu]"), button => {
    const name = button.dataset.menu!;
    const panel = root.querySelector<HTMLElement>('#' + button.getAttribute("aria-controls"))!;
    const close = panel.querySelector<HTMLButtonElement>("[data-close]")!;
    return { name, button, panel, close };
  });

  function show(active: string | null) {
    root.classList.toggle("collapsed", active === null);
    for (const { name, button, panel } of items) {
      panel.hidden = name !== active;
      button.setAttribute("aria-expanded", String(!panel.hidden));
    }
  }

  for (const [index, { name, button, panel, close }] of items.entries()) {
    button.addEventListener("click", () => {
      if (!panel.hidden) {
        show(null);
        return;
      }
      show(name);
      onOpen(name);
    });
    close.addEventListener("click", () => {
      show(null);
      button.focus();
    });
    button.addEventListener("keydown", event => {
      const last = items.length - 1;
      const next: Record<string, number> = {
        ArrowLeft: index ? index - 1 : last,
        ArrowUp: index ? index - 1 : last,
        ArrowRight: index === last ? 0 : index + 1,
        ArrowDown: index === last ? 0 : index + 1,
        Home: 0,
        End: last,
      };
      const target = items[next[event.key]];
      if (!target) return;
      event.preventDefault();
      target.button.focus();
    });
  }
  // Rendering the initial panel must not trigger device permission prompts.
  show("tracking");
}
