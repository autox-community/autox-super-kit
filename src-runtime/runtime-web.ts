// 使用 plugins/vite-plugin-init-autox-bridge.ts 转为 js, 添加到 html 中
class AutoxBridge {
  // private _callback_store: { [key: number]: Function }
  private _callbackMap: Map<number, Function>

  private _callbackCounter: number

  constructor() {
    this._callbackMap = new Map()
    this._callbackCounter = 0
  }

  private _setCallback(callback: Function) {
    if (this._callbackCounter >= 1000000) {
      this._callbackCounter = 0
    } else {
      this._callbackCounter += 1
    }
    this._callbackMap.set(this._callbackCounter, callback)
    return this._callbackCounter
  }

  private _getCallback(id: number) {
    const callback = this._callbackMap.get(id)
    if (callback) {
      this._callbackMap.delete(id)
    }
    return callback
  }

  /**
   * 调用 aj 的函数
   * @param cmd 函数名
   * @param args 参数 / 参数数组 / "[code]"
   * @param callback 回调函数
   */
  public invoke(cmd: string, args: any | any[] | "[code]", callback?: Function) {
    let callId = -1
    try {
      if (callback) {
        callId = this._setCallback(callback)
      }
      const data = JSON.stringify({
        cmd,
        args,
        callId,
      })
      // 通过特殊的前缀，把数据传给 aj
      console.log(`jsbridge://${encodeURIComponent(data)}`)
    } catch (e) {
      console.trace(e)
    }
  }

  /**
   * aj 调用这个函数，来传递返回值
   */
  public callback(data: { callId: number; args: any }) {
    const callId = data.callId
    const args = data.args

    const callbackFn = this._getCallback(callId) // 获取函数指针
    if (callbackFn) {
      callbackFn(args) // 调用
    }
  }
}
// @ts-expect-error 在 web 中调用
const MyAutoxBridge = new AutoxBridge()
