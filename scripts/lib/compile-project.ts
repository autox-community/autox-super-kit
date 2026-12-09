import type { Buffer } from "node:buffer"
import type { InputOptions, Plugin, RolldownOptions } from "rolldown"
import { spawn } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { cwd, env, platform } from "node:process"
import { transform } from "@swc/core"
import { build } from "rolldown"
import copy from "rolldown-plugin-copy"
import { unplugin_transform_autojs_native_ui } from "../../plugins/unplugin-transform-autojs-native-ui"
import { unplugin_transform_autojs_web_ui } from "../../plugins/unplugin-transform-autojs-web-ui"
import { _is_build, _is_dev, _is_prod, _out_aj_dir_path, _web_dev_port } from "./config"
import { get_one_ip, my_plugin_log } from "./utils"
import { watcher } from "./watcher"

interface IOptions {
  /** 开启 web 项目的编译 */
  enable_web?: boolean
  /** 开发环境打包后执行的函数 */
  dev_bundle_end_fn?: () => void
}

export async function compile_project(options?: IOptions) {
  const { enable_web = true, dev_bundle_end_fn } = options || {}

  console.log("-------------")
  console.log(
    "环境变量:",
    JSON.stringify({
      My_Node_Env: env.My_Node_Env, // "./scripts" 中使用, 在 package.json scripts 中赋值
      _is_prod,
      _is_dev,
      _is_build,
      enable_web,
    }),
  )
  console.log("-------------")

  my_plugin_log("开始编译代码...")

  // 选择的 ip
  let selected_ip = ""
  if (enable_web && _is_dev) {
    selected_ip = await get_one_ip()
  }

  const rolldown_options = {
    input: "src-autox/main.tsx", // 入口
    platform: "neutral",
    tsconfig: "./tsconfig.autox.json",
    // 公共插件, 每个产物都会执行
    // 插件从前到后执行, 顺序调换, 最终会产生差异
    plugins: [
      plugin_native_ui(),
      enable_web && plugin_web_ui(selected_ip, _web_dev_port),
      plugin_swc(),
      plugin_top_ui_str(),
      plugin_copy_file(),
      //_is_prod && plugin_remove_jsx_comment(),
    ],
    output: {
      file: "out/main.js",
      format: "esm", // 编译为 es 模块，可以做到 0 添加，其他模块类型都会注入一些模块代码
      strict: false,
      plugins: [], // 每个产物单独的插件
    },
  } satisfies RolldownOptions

  if (_is_build) {
    const timeLabel = "编译时间："
    console.time(timeLabel)

    // 清空 out 目录
    fs.rmSync(_out_aj_dir_path, { recursive: true, force: true })

    let tasks: Promise<void>[] = []

    if (enable_web) {
      // vite 打包到 out
      tasks.push(build_web())
    }

    // 编译 Auto.js
    tasks.push(build_autojs(rolldown_options))

    await Promise.all(tasks)

    my_plugin_log("代码编译完成...")
    console.timeEnd(timeLabel) // 耗时
  } else {
    my_plugin_log("监听 autojs 代码的更改 并 重新编译")
    watcher(
      {
        ...rolldown_options,
        watch: {
          buildDelay: 1000,
        },
      },
      dev_bundle_end_fn,
    )
  }
}

async function build_autojs(input_options: InputOptions) {
  await build(input_options)
}

async function build_web() {
  await exec_web_build_async()

  const html_path = path.join(_out_aj_dir_path, "index.html")
  transform_assets_path_in_html(html_path)
}

/** 执行 vite 命令，打包 web 项目 */
function exec_web_build_async() {
  return new Promise<boolean>((resolve, reject) => {
    // 打包并输出到 out 目录
    const exec = spawn("npx", ["vite", "build", "--outDir", "out", "--emptyOutDir", "false"], {
      cwd: cwd(),
      shell: platform === "win32", // 兼容 ".cmd" 文件
    })

    exec.stdout.on("data", (chunk: Buffer) => {
      const str = chunk.toString().trim() // 排除空行
      if (str) {
        console.log(str) // 输出内容
      }
    })

    exec.on("close", () => {
      resolve(true) // 结束
    })

    exec.on("error", (err) => {
      reject(err)
    })
  })
}

/** 处理 assets 的路径格式 */
function transform_assets_path_in_html(p_file_path: string) {
  // 读取 html 内容
  let html_code = fs.readFileSync(p_file_path, { encoding: "utf-8" })
  // 替换路径
  html_code = html_code.replace(/"\/assets\//g, '"assets/')

  fs.writeFileSync(p_file_path, html_code)
}

/** 处理 web 地址 */
function plugin_web_ui(ip: string, port: number) {
  return unplugin_transform_autojs_web_ui.rolldown({
    web_dev_ip: ip,
    web_dev_port: port,
  })
}

/** 处理 原生 ui */
function plugin_native_ui() {
  return unplugin_transform_autojs_native_ui.rolldown()
}

/** 顶部添加 "ui;" */
function plugin_top_ui_str() {
  return {
    name: "top_ui_str",
    renderChunk(code) {
      return `"ui";${code}`
    },
  } satisfies Plugin
}

/** 移除 jsx 中的注释 */
function plugin_remove_jsx_comment() {
  return {
    name: "remove_jsx_comment",
    renderChunk(code) {
      // eg: {/* 我是 jsx 中的注释 */}
      const regex = /\{\/\*[\s\S]*?\*\/\}/g
      return code.replace(regex, "")
    },
  } satisfies Plugin
}

/** 复制文件 */
function plugin_copy_file() {
  return copy({
    targets: [{ src: "src-autox/project.json", dest: "out" }],
  })
}

/** 调用 swc 将 代码转为 es5，混淆代码 */
function plugin_swc() {
  return {
    name: "swc-es5",
    async renderChunk(code) {
      const result = await transform(code, {
        jsc: {
          target: "es5", // 核心：降级到 ES5
          parser: {
            syntax: "typescript",
            tsx: false,
          },
          loose: false,
          minify: {
            // 混淆
            mangle: {
              topLevel: true,
              keepClassNames: false,
              keepFnNames: false,
              keepPrivateProps: false,
              ie8: false,
              safari10: false,
              // 白名单（排除混淆）
              reserved: [],
            },
            // 压缩 与 代码移除
            compress: {
              defaults: false,
              unused: true,
            },
          },
        },
        module: {
          type: "es6", // 保持 ESM 输出，让 Rolldown 继续处理模块图
        },
      })
      return result.code
    },
  } satisfies Plugin
}
