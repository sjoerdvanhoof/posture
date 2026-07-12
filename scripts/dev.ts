export {};
await Bun.spawn(["bun", "scripts/patch-electron-dev.ts"], { stdout: "inherit", stderr: "inherit" }).exited;
const server = Bun.spawn(["bun", "--hot", "src/index.ts"], { stdout: "inherit", stderr: "inherit" });
let ready = false;
for (let attempt = 0; attempt < 40; attempt++) {
  try {
    const response = await fetch("http://localhost:3000");
    if (response.ok) { ready = true; break; }
  } catch { /* server is still starting */ }
  await Bun.sleep(250);
}
if (!ready) { server.kill(); throw new Error("Renderer development server did not start"); }
const electron = Bun.spawn(["bun", "run", "build:electron"], { stdout: "inherit", stderr: "inherit" });
if ((await electron.exited) === 0) {
  const electronEnv: Record<string, string | undefined> = { ...process.env, HOUDING_DEV_URL: "http://localhost:3000" };
  delete electronEnv["ELECTRON_RUN_AS_NODE"];
  const app = Bun.spawn(["electron", "."], { stdout: "inherit", stderr: "inherit", env: electronEnv });
  process.on("SIGINT", () => { app.kill(); server.kill(); });
  await app.exited;
}
server.kill();
