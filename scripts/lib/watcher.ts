import type { RolldownOptions } from "rolldown"
import { watch } from "rolldown"
// 使用 rolldown 的 watch 去监听 auto.js 代码
export function watcher(options: RolldownOptions, bundle_end_fn?: () => void) {
  const rolldown_watcher = watch(options)

  rolldown_watcher.on("event", (event) => {
    if (event.code === "BUNDLE_END") {
      console.log(`耗时:${event.duration / 1000}s`)
      event.result.close() // 触发内部事件 closeBundle, 清理资源
      // 执行一些额外操作
      bundle_end_fn?.()
    }

    if (event.code === "ERROR") {
      console.log("错误")
      console.error(event.error)
      event.result?.close()
    }
  })

  rolldown_watcher.on("change", (id, { event }) => {
    console.log(`📄 ${event}: ${id} `)
  })
}
