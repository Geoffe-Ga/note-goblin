import { codeOf, services } from "./claude";

export interface FileWords {
  done: string;
  failed: string;
  unavailable: string;
}

/** Hands a file to the writer's device, and says how that went. */
export async function saveFile(
  filename: string,
  data: Blob,
  words: FileWords,
): Promise<string> {
  if (!services.downloads) return words.unavailable;
  try {
    await services.downloads.save({ filename, data });
    return words.done;
  } catch (error) {
    return codeOf(error) === "declined"
      ? "Not saved, because you said no."
      : words.failed;
  }
}

export const TEXT_FILE: FileWords = {
  done: "Saved to your device.",
  failed: "It didn't save. Try again.",
  unavailable: "Files can't be saved from here. Open the page in Claude.",
};
