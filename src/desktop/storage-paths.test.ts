import { describe, expect, test } from "bun:test";
import path from "node:path";
import { DEVELOPMENT_DATA_DIRECTORY, PACKAGED_DATA_DIRECTORY, userDataPath } from "./storage-paths";

describe("desktop storage paths", () => {
  test("keeps packaged calibration separate from development data", () => {
    const appData = path.join("tmp", "application-support");
    expect(userDataPath(appData, true)).toBe(path.join(appData, PACKAGED_DATA_DIRECTORY));
    expect(userDataPath(appData, false)).toBe(path.join(appData, DEVELOPMENT_DATA_DIRECTORY));
    expect(userDataPath(appData, true)).not.toBe(userDataPath(appData, false));
  });

  test("uses the stable application identifier for releases", () => {
    expect(PACKAGED_DATA_DIRECTORY).toBe("nl.houding.app");
  });
});
