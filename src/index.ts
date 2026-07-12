import { serve } from "bun";
import index from "./index.html";

const server = serve({
  port: Number(process.env.PORT ?? 3000),
  routes: {
    // Serve index.html for all unmatched routes.
    "/*": index,

    "/api/hello": {
      async GET(req) {
        return Response.json({
          message: "Hello, world!",
          method: "GET",
        });
      },
      async PUT(req) {
        return Response.json({
          message: "Hello, world!",
          method: "PUT",
        });
      },
    },

    "/api/hello/:name": async req => {
      const name = req.params.name;
      return Response.json({
        message: `Hello, ${name}!`,
      });
    },

    "/models/:folder/:file": req => {
      const allowed = new Set(["model.json", "group1-shard1of2.bin", "group1-shard2of2.bin"]);
      if (req.params.folder !== "movenet" || !allowed.has(req.params.file)) return new Response("Not found", { status: 404 });
      return new Response(Bun.file(`src/models/movenet/${req.params.file}`));
    },

    "/vendor/:file": req => {
      const files: Record<string, string> = {
        "tf.min.js": "node_modules/@tensorflow/tfjs/dist/tf.min.js",
        "pose-detection.min.js": "node_modules/@tensorflow-models/pose-detection/dist/pose-detection.min.js",
      };
      const file = files[req.params.file];
      return file ? new Response(Bun.file(file), { headers: { "content-type": "text/javascript" } }) : new Response("Not found", { status: 404 });
    },
  },

  development: process.env.NODE_ENV !== "production" && {
    // Enable browser hot reloading in development
    hmr: true,

    // Echo console logs from the browser to the server
    console: true,
  },
});

console.log(`🚀 Server running at ${server.url}`);
