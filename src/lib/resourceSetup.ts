import { appDataDir, join } from "@tauri-apps/api/path";
import { open } from "@tauri-apps/plugin-dialog";
import { mkdir, readFile, writeFile } from "@tauri-apps/plugin-fs";
import { openUrl } from "@tauri-apps/plugin-opener";
import { ensureReady, type FFLContext } from "./fflRenderer";

const filename = "AFLResHigh_2_3.dat";

export function resourceProblem(bytes: Uint8Array): string | null {
  const header = String.fromCharCode(...bytes.subarray(0, 4));
  if (header === "PK\x03\x04") {
    return `Extract the ZIP, then choose ${filename} inside.`;
  }
  if (bytes.length < 1_000_000 || bytes.length > 16_000_000) {
    return `This file is too ${bytes.length < 1_000_000 ? "small" : "large"}. Choose ${filename} from the extracted folder.`;
  }
  if (header !== "FFRA") {
    return `This file is missing the FFRA header. Choose ${filename} from the extracted folder.`;
  }
  return null;
}

function initialize(resource: Uint8Array) {
  return ensureReady({ resource, wasmUrl: "/ffl-emscripten.wasm" });
}

async function installedResource() {
  return readFile(await join(await appDataDir(), filename));
}

export async function loadFflContext(desktop: boolean): Promise<FFLContext> {
  let warning = "";
  if (desktop) {
    const bytes = await installedResource().catch(() => null);
    if (bytes) {
      warning = resourceProblem(bytes) ?? "";
      if (!warning) {
        try {
          return await initialize(bytes);
        } catch {
          warning = "The saved file could not start the renderer. Choose a fresh copy.";
        }
      }
    }
  }

  // Development builds can supply a local copy via Vite's public directory.
  try {
    const response = await fetch(`/${filename}`);
    if (!response.ok) throw new Error("Resource unavailable");
    const bytes = new Uint8Array(await response.arrayBuffer());
    const problem = resourceProblem(bytes);
    if (problem) throw new Error(problem);
    return await initialize(bytes);
  } catch (error) {
    if (!desktop) throw error;
  }
  return promptForResource(warning);
}

async function promptForResource(warning: string): Promise<FFLContext> {
  const gate = document.querySelector<HTMLDialogElement>("#resource-gate")!;
  const pick = gate.querySelector<HTMLButtonElement>("#resource-gate-pick")!;
  const download = gate.querySelector<HTMLAnchorElement>("#resource-gate-download")!;
  const fallback = gate.querySelector<HTMLElement>("#resource-gate-fallback")!;
  const url = fallback.querySelector<HTMLInputElement>("input")!;
  const status = gate.querySelector<HTMLElement>("#resource-gate-status")!;
  gate.oncancel = (event) => event.preventDefault();
  download.onclick = async (event) => {
    event.preventDefault();
    try {
      await openUrl(download.href);
      fallback.hidden = true;
    } catch {
      url.value = download.href;
      fallback.hidden = false;
      url.focus();
      url.select();
    }
  };
  status.textContent = warning;
  gate.showModal();

  async function waitForClick(label: string) {
    pick.textContent = label;
    pick.disabled = false;
    pick.focus();
    await new Promise<void>((resolve) => {
      pick.addEventListener("click", () => resolve(), { once: true });
    });
    pick.disabled = true;
    status.textContent = "";
  }

  while (true) {
    await waitForClick("Choose file…");
    let path;
    try {
      path = await open({
        title: `Choose ${filename}`,
        multiple: false,
        directory: false,
        filters: [
          { name: "Mii resource file", extensions: ["dat"] },
          { name: "All files", extensions: ["*"] },
        ],
      });
    } catch {
      status.textContent = "Could not open the file picker. Try again or restart MiiTuber.";
      continue;
    }
    if (!path) continue;

    let bytes;
    try {
      bytes = await readFile(path);
    } catch {
      status.textContent = "Could not read the file. Check that you can open it and choose it again.";
      continue;
    }
    const problem = resourceProblem(bytes);
    if (problem) {
      status.textContent = problem;
      continue;
    }

    let context;
    try {
      context = await initialize(bytes);
    } catch {
      status.textContent = "Could not start the renderer. Choose a fresh copy or restart MiiTuber.";
      continue;
    }

    // FFL caches the initialized context. Retry saving those exact bytes.
    while (true) {
      try {
        const dir = await appDataDir();
        await mkdir(dir, { recursive: true });
        await writeFile(await join(dir, filename), bytes);
        gate.close();
        return context;
      } catch {
        status.textContent = "Could not save the file. Check disk space and write permissions, then retry.";
        await waitForClick("Retry save");
      }
    }
  }
}
