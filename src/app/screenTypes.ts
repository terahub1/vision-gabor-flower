export type ScreenId =
  | "parent-intro"
  | "home"
  | "difficulty"
  | "cosmic-difficulty"
  | "game"
  | "cosmic-game"
  | "round-result"
  | "outdoor-break"
  | "cosmic-break"
  | "cosmic-complete"
  | "session-summary"
  | "record"
  | "settings";

export interface ScreenView {
  element: HTMLElement;
  mount?: () => void;
  unmount?: () => void;
}

export type Navigate = (screen: ScreenId) => void;

export function createScreenShell(
  eyebrow: string,
  title: string,
  body: string,
): HTMLElement {
  const section = document.createElement("section");
  section.className = "screen-card";
  section.innerHTML = `
    <p class="eyebrow">${eyebrow}</p>
    <h1>${title}</h1>
    <p class="lead">${body}</p>
  `;
  return section;
}

export function createButton(label: string, onClick: () => void, secondary = false): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = secondary ? "button button-secondary" : "button";
  button.textContent = label;
  button.addEventListener("click", onClick);
  return button;
}

export function addActions(container: HTMLElement, ...buttons: HTMLButtonElement[]): void {
  const actions = document.createElement("div");
  actions.className = "actions";
  actions.append(...buttons);
  container.append(actions);
}
