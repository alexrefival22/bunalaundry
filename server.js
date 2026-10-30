const path = require("path");

process.env.NODE_ENV = "production";
process.env.HOSTNAME = "0.0.0.0";

const distDir = process.env.BUNA_NEXT_DIST_DIR || ".next";

require(path.join(__dirname, distDir, "standalone", "server.js"));