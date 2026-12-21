import { expect, it, vi } from "vitest";
import { wireInspector } from "./inspector";

function fixture() {
  const buttons = ["avatar", "tracking", "mic", "scene", "advanced"].map(name => {
    const panel = Object.assign(new EventTarget(), {
      hidden: true, querySelector: () => close,
    });
    const close = new EventTarget();
    return Object.assign(new EventTarget(), {
      dataset: { menu: name }, panel, close, focus: vi.fn(),
      setAttribute: vi.fn(), getAttribute: () => "panel-" + name,
    });
  });
  const root = {
    querySelectorAll: () => buttons,
    querySelector: (id: string) => buttons.find(b => "#panel-" + b.dataset.menu === id)?.panel,
    classList: { toggle: vi.fn() },
  };
  const onOpen = vi.fn();
  wireInspector(root as unknown as HTMLElement, onOpen);
  const visible = () => buttons.filter(b => !b.panel.hidden).map(b => b.dataset.menu);
  return { buttons, visible, root, onOpen };
}

it("starts on Tracking without triggering device permission or stacking panels", () => {
  const { buttons, visible, onOpen } = fixture();
  expect(visible()).toEqual(["tracking"]);
  expect(onOpen).not.toHaveBeenCalled();
  for (const button of buttons) {
    button.dispatchEvent(new Event("click"));
    expect(visible()).toEqual([button.dataset.menu]);
    expect(button.setAttribute).toHaveBeenLastCalledWith("aria-expanded", "true");
    expect(onOpen).toHaveBeenLastCalledWith(button.dataset.menu);
  }
});

it("collapses with either the close control or the active section and restores focus", () => {
  const { buttons, visible, root } = fixture();
  const tracking = buttons[1];
  tracking.close.dispatchEvent(new Event("click"));
  expect(tracking.focus).toHaveBeenCalled();
  expect(visible()).toEqual([]);
  expect(root.classList.toggle).toHaveBeenLastCalledWith("collapsed", true);
  tracking.dispatchEvent(new Event("click"));
  expect(visible()).toEqual(["tracking"]);
  tracking.dispatchEvent(new Event("click"));
  expect(visible()).toEqual([]);
  expect(tracking.setAttribute).toHaveBeenLastCalledWith("aria-expanded", "false");
});

it("moves focus across the rail without activating a device", () => {
  const { buttons, visible, onOpen } = fixture();
  buttons[0].dispatchEvent(Object.assign(new Event("keydown"), { key: "ArrowLeft" }));
  expect(buttons[4].focus).toHaveBeenCalled();
  buttons[4].dispatchEvent(Object.assign(new Event("keydown"), { key: "Home" }));
  expect(buttons[0].focus).toHaveBeenCalled();
  expect(visible()).toEqual(["tracking"]);
  expect(onOpen).not.toHaveBeenCalled();
});
