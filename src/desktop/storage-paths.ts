import path from "node:path";

export const PACKAGED_DATA_DIRECTORY = "nl.houding.app";
export const DEVELOPMENT_DATA_DIRECTORY = "nl.houding.app-development";

export function userDataPath(appDataPath: string, isPackaged: boolean) {
  return path.join(appDataPath, isPackaged ? PACKAGED_DATA_DIRECTORY : DEVELOPMENT_DATA_DIRECTORY);
}
