import tailwind from "bun-plugin-tailwind";
import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";

const outdir = path.join(process.cwd(), "dist");
await rm(outdir, { recursive: true, force: true });

const entrypoints = [...new Bun.Glob("src/**/*.html").scanSync()];

const result = await Bun.build({
  entrypoints,
  outdir,
  plugins: [tailwind],
  minify: true,
  target: "browser",
  sourcemap: "linked",
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  naming: { entry: "[dir]/[name].[ext]", chunk: "[name]-[hash].[ext]", asset: "[name]-[hash].[ext]" },
});

for (const output of result.outputs) {
  console.log(` ${path.relative(process.cwd(), output.path)}  ${(output.size / 1024).toFixed(1)} KB`);
}
await cp(path.join(process.cwd(), "src/models"), path.join(outdir, "models"), { recursive: true });
await mkdir(path.join(outdir, "vendor"), { recursive: true });
await cp(path.join(process.cwd(), "src/vendor/tf.min.js"), path.join(outdir, "vendor/tf.min.js"));
await cp(path.join(process.cwd(), "src/vendor/pose-detection.min.js"), path.join(outdir, "vendor/pose-detection.min.js"));
