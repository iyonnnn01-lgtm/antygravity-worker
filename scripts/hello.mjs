import os from "node:os";
import fs from "node:fs";
import path from "node:path";

const outputDir = path.resolve("output");
fs.mkdirSync(outputDir, { recursive: true });

const info = {
  worker: "antygravity-worker",
  runtime: `node ${process.version}`,
  platform: `${os.platform()} ${os.arch()}`,
  cpus: os.cpus().length,
  timestamp: new Date().toISOString(),
};

const outFile = path.join(outputDir, "worker-info.json");
fs.writeFileSync(outFile, JSON.stringify(info, null, 2));
console.log("Selesai:", outFile);
console.log(JSON.stringify(info, null, 2));
