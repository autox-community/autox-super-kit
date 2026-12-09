import path from "node:path"
import { cwd, env } from "node:process"

export const _autojs_server_port = 9317
export const _web_dev_port = 5173

export const _out_aj_dir_path = getDirPath("out")

export const _node_env = env.My_Node_Env
export const _is_dev = _node_env === "dev"
export const _is_prod = _node_env === "prod"

/** 执行的是 打包 命令 */
export const _is_build = env.My_Is_Build ?? false

function getDirPath(name: string) {
  return path.join(cwd(), name)
}
