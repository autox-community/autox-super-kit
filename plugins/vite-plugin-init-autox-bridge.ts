import type { PluginOption } from "vite"
import { transformFile } from "@swc/core"

export async function initAutoxBridge() {
  const output_obj = await transformFile("src-runtime/runtime-web.ts", {
    jsc: {
      target: "es5",
      parser: {
        syntax: "typescript",
        tsx: false,
      },
      minify: {
        // 混淆
        mangle: {
          topLevel: false,
          keepClassNames: false,
          keepFnNames: false,
          keepPrivateProps: false,
          ie8: false,
          safari10: false,
          // 白名单（排除混淆）
          reserved: ["MyAutoxBridge"],
        },
        // 压缩 与 代码移除
        compress: {
          defaults: false,
          unused: false,
        },
      },
    },
  })

  // js 代码
  const js_str = output_obj.code

  // 开发环境 注入 vConsole
  const vConsoleScript = ""
  // if (_is_dev) {
  //   vConsoleScript = `
  //   <script src="https://unpkg.com/vconsole@latest/dist/vconsole.min.js"></script>
  //   <script>
  //     // VConsole will be exported to "window.VConsole" by default.
  //     var vConsole = new window.VConsole();
  //   </script>
  // `
  // }

  return {
    name: "init-autox-bridge",
    transformIndexHtml(html) {
      return html.replace("</title>", `</title><script>${js_str}</script>${vConsoleScript}`)
    },
  } satisfies PluginOption
}
