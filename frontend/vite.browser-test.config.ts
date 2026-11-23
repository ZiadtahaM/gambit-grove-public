import { fileURLToPath } from "node:url";
import baseConfig from "./vite.config";

export default async function browserTestConfig() {
  const config = await baseConfig();
  return {
    ...config,
    resolve: {
      ...config.resolve,
      alias: [
        { find: /^@clerk\/react$/, replacement: fileURLToPath(new URL("../tests/fixtures/clerk.ts", import.meta.url)) },
        ...config.resolve.alias,
      ],
    },
    server: { ...config.server, fs: { allow: [".."] } },
  };
}
