import { toast } from 'vue-sonner'
import backgroundService from '@/services/background'
import hostFS from '@/utils/host-fs'

export const useBackgroundStore = defineStore('background', () => {
  const { dayjs } = utils
  const backgrounds = ref([])
  const currentBackgroundId = ref(null)
  const total = ref(0)
  const loading = ref(false)
  const currentPage = ref(0)
  const pageSize = ref(30)

  const defaultData = {
    filename: "bing wallpaper",
    source: "//api.paugram.com/bing",
    sourcePath: "//api.paugram.com/bing",
    sourceType: "url",
    useFileSystem: false, // 是否使用新文件系统
    fit: "cover", // 背景填充方式
    hposition: "center", // 背景填充水平位置
    vposition: "center", // 背景填充垂直位置
    visible: true,
    maskEnabled: true,
    maskFrom: 0,
    maskTo: 100,
    state: "idle", // pause || play
    autoPause: true, // 播放页离开自动暂停
    volume: 0.1, // 音量
    muted: true, // 静音
    order: 0, // 背景排序
    viewSize: 0, // 视图大小,控制视图缩放
    rotate: "0deg", // 旋转角度deg
    opacity: 1, // 透明度
    maskImage: "none", // 遮罩图片
    maskImageStyle: "none", // 遮罩样式
    maskImagePosition: '[]', // 遮罩滑块位置
  }

  const emptyData = {
    filename: "(空)",
    source: "empty",
    sourcePath: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
    sourceType: "local",
    maskEnabled: false,
  }

  const currentBackground = computed(() => {
    return backgrounds.value.find(item => item.id === currentBackgroundId.value)
  })

  const hasMore = computed(() => {
    return backgrounds.value.length < total.value
  })


  const isDefault = computed(() => {
    return currentBackground.value?.filename === defaultData.filename &&
      currentBackground.value?.sourcePath === defaultData.sourcePath
  })



  const isFilePicker = computed(() => {
    return "showDirectoryPicker" in window &&
      "showOpenFilePicker" in window &&
      "showSaveFilePicker" in window
  })

  // ---- WebView2 宿主文件句柄交换 ----
  //
  // File System Access 的授权是 handle 级的：页面刷新后权限回到 prompt，
  // 而 requestPermission() 必须由用户手势触发。壁纸模式下没有人点，
  // 所以每次加载都读不到本地文件。宿主按路径重新造一批已授权的句柄推回来，
  // 具体传输在 utils/host-fs.js。

  async function initBackground() {
    await loadBackgrounds()
    if (total.value === 0) {
      await addBackground(defaultData)
      await loadBackgrounds()
    }

    // 时序必须卡在 loadAllPath 之前，否则那里会先因为权限是 prompt 而失败
    await hostFS.wait()

    await loadAllPath()
    currentBackgroundId.value = backgrounds.value[0].id
  }

  async function loadBackgrounds() {
    loading.value = true
    try {
      const data = await backgroundService.getAll({ orderBy: 'order',})
      backgrounds.value =  data
      // console.log(data, backgrounds.value)
      total.value = await backgroundService.getTotal()
      // console.log(backgrounds.value.length, total.value)
    } catch (error) {
      console.error('加载背景列表失败:', error)
    } finally {
      loading.value = false
    }
  }

  const loadAllPath = async () => {
    for (const item of backgrounds.value) {
      // if (item.sourcePath) continue
      // 如果不可见则跳过文件解析 提高性能 减少开支
      if (item.visible === false) continue
      if (item.sourceType === 'url') {
        if (item.source.includes('%')) {
          item.sourcePath = decodeURI(item.source)
        } else {
          item.sourcePath = item.source
        }
      }
      else if (item.sourceType === 'local') {
        // 如果是使用的文件系统，则重新获取文件URL
        if (item.useFileSystem) {
          // 宿主推来的句柄权限在创建时就已授予，优先用它的；
          // 没推到（非 WebView2、或宿主还没记过路径）就退回原来的句柄
          const hostHandle = hostFS.get(item.id)
          if (hostHandle) item.source = hostHandle

          // 释放旧的blob URL
          URL.revokeObjectURL(item.sourcePath)
          // 获取新的blob URL
          item.sourcePath = await getFileURL(item.source)
          // 更新数据库
          if (!item.sourcePath) await updateSourcePath(item.id, item.sourcePath)
        }
        else {
          // 什么都不做直接用base64编码
        }

      }
    }
  }

  async function loadMore() {
    if (hasMore.value && !loading.value) {
      await loadBackgrounds(currentPage.value + 1, pageSize.value)
    }
  }

  async function loadBackgroundById(id) {
    loading.value = true
    try {
      return await backgroundService.getById(id)
    } catch (error) {
      console.error('加载背景详情失败:', error)
      return null
    } finally {
      loading.value = false
    }
  }

  const getFileURL = async (source) => {
    // console.log('source', source,typeof source)
    if (typeof source !== 'object') {
      return null
    }
    try {
      const file = await source.getFile()
      return URL.createObjectURL(file)
    } catch (error) {
      if (error.message.includes('FileSystemFileHandle')) {
        toast.warning('获取背景文件URL失败', {
          description: '请检查背景文件是否存在或是否被授权访问',
          duration: 1e7,
          closeButton: true,
          action: {
            label: '授权',
            onClick: async () => {
              const userPermission = await verifyPermission(currentBackground.value.source, false)
              if (userPermission) {
                toast.success('已授权成功，稍后将自动刷新页面', {
                  onAutoClose: () => {
                    location.reload()
                  }
                })
              }
            }
          }
        })
      } else {
        console.error(error.message)
      }
    }

    return null
  }

  async function verifyPermission(fileHandle, withWrite = false) {
    const opts = {}
    if (withWrite) {
      opts.mode = "readwrite"
    } else {
      opts.mode = "read"
    }

    // 检查是否已经拥有相应权限，如果是，返回 true。
    if ((await fileHandle.queryPermission(opts)) === "granted") {
      return true
    }

    // 为文件请求权限，如果用户授予了权限，返回 true。
    if ((await fileHandle.requestPermission(opts)) === "granted") {
      return true
    }

    // 用户没有授权，返回 false。
    return false
  }

  const addNewBackground = async () => {
    try {
      const updatedId = await addBackground({ ...defaultData, ...emptyData, order: total.value + 1 })
      console.log(updatedId)
      const newData = await loadBackgroundById(updatedId)
      if (newData) {
        backgrounds.value.push(newData)
      }
      total.value = await backgroundService.getTotal()
      if (!updatedId) return false
      return updatedId
    } catch (error) {
      console.error('添加新背景失败:', error)
      return false
    }
  }

  async function addBackground(background) {
    try {
      const updatedId = await backgroundService.save({ ...background, createTime: dayjs().toDate() })
      return updatedId
    } catch (error) {
      console.error('添加背景失败:', error)
      return false
    }
  }

  const updateSourcePath = async (id, sourcePath) => {
    try {
      const updatedId = await backgroundService.updateSourcePath(id, sourcePath)
      if (updatedId) {
        const index = backgrounds.value.findIndex(item => item.id == updatedId)
        if (index !== -1) {
          const item = await loadBackgroundById(updatedId)
          backgrounds.value[index] = item
        }
        return true
      }
      return false
    } catch (error) {
      console.error('更新背景源路径失败:', error)
      return false
    }
  }

  async function updateBackground(background) {
    try {
      const updatedId = await backgroundService.save(background)
      // console.log(updatedId)
      if (updatedId) {
        const index = backgrounds.value.findIndex(item => item.id == updatedId)
        if (index !== -1) {
          const item = await loadBackgroundById(updatedId)
          backgrounds.value[index] = item
        }
      }
      return true
    } catch (error) {
      console.error('更新背景失败:', error)
      return false
    }
  }

  const updateAllBackgrounds = async (backgrounds) => {
    try {
      const updated = await backgroundService.saveAll(backgrounds)
      // console.log(updated)
      if (updated) {
        refresh()
      }
    } catch (error) {
      console.error('更新所有背景失败:', error)
    }
  }


  async function removeBackground(id) {
    try {
      await backgroundService.remove(id)
      backgrounds.value = backgrounds.value.filter(item => item.id !== id)
      total.value = await backgroundService.getTotal()
      return true
    } catch (error) {
      console.error('删除背景失败:', error)
      return false
    }
  }

  async function removeBackgrounds(ids) {
    try {
      await backgroundService.removeAll(ids)
      backgrounds.value = backgrounds.value.filter(item => !ids.includes(item.id))
      total.value = await backgroundService.getTotal()
      return true
    } catch (error) {
      console.error('删除多个背景失败:', error)
      return false
    }
  }

  async function refresh() {
    await loadBackgrounds()
    await loadAllPath()
  }

  const resetBackground = async () => {
    try {
      await updateBackground({ ...currentBackground.value, ...defaultData })
      await loadBackgrounds()
    } catch (error) {
      console.error('重置背景失败:', error)
    }
  }

  async function clearAll() {
    try {
      await backgroundService.clear()
      total.value = 0
    } catch (error) {
      console.error('清空背景失败:', error)
    }
  }

  async function updateSource(id, sourceData) {
    try {
      const updatedId = await backgroundService.updateSource(id, sourceData)
      if (updatedId) {
        currentBackgroundId.value = updatedId
        await loadBackgrounds()
        return true
      }
      return false
    } catch (error) {
      console.error('更新背景源失败:', error)
      return false
    }
  }

  const updateState = async (id, state) => {
    try {
      const updatedId = await backgroundService.updateState(id, state)
      // console.log('更新状态:',updatedId)
      if (updatedId) {
        currentBackgroundId.value = updatedId
        await loadBackgrounds()
        return true
      }
      return false
    } catch (error) {
      console.error('更新状态失败:', error)
      return false
    }
  }



  async function searchBackgrounds(query) {
    loading.value = true
    try {
      const results = await backgroundService.search(query)
      backgrounds.value = results
      total.value = results.length
      return results
    } catch (error) {
      console.error('搜索背景失败:', error)
      return []
    } finally {
      loading.value = false
    }
  }

  return {
    defaultData,
    backgrounds,
    currentBackgroundId,
    currentBackground,
    total,
    loading,
    hasMore,
    isDefault,
    isFilePicker,
    verifyPermission,
    initBackground,
    resetBackground,
    loadBackgrounds,
    loadMore,
    getFileURL,
    loadBackgroundById,
    addNewBackground,
    addBackground,
    updateBackground,
    updateAllBackgrounds,
    removeBackground,
    removeBackgrounds,
    refresh,
    clearAll,
    updateSource,
    updateState,
    searchBackgrounds,
  }
})
