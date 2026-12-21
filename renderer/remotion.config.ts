import fs from "node:fs";
import { Config } from "@remotion/cli/config";

const MAC_SYSTEM_CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
if (fs.existsSync(MAC_SYSTEM_CHROME)) {
  // Avoids Chromium headless-shell icudtl.dat path bug when project path contains CJK characters (e.g. '毕设')
  Config.setBrowserExecutable(MAC_SYSTEM_CHROME);
}

Config.setVideoImageFormat("png");
Config.setOverwriteOutput(true);
